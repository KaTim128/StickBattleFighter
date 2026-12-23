import type { RigidBody } from '@dimforge/rapier2d';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { THROWING } from '../data/combat/throwing';
import {
  CAR_EXPLOSION,
  footprint,
  isFragile,
  isHurdle,
  kindOf,
  MATERIAL_TOUGHNESS,
  type Material,
  type PropKind,
  type PropPlacement,
} from '../data/objects/props';
import type { PhysicsWorld, Vec2 } from '../physics/physics-world';
import { Debris } from './debris';

/**
 * Interactive arena props (owner request, 11/11/2026): when a fighter hits a
 * table, chair or anything else, it moves or breaks depending on its durability.
 *
 *  - Every solid floor prop has a physics body that starts **planted**, so
 *    walking into furniture never shoves it (the layout stays readable and
 *    navigation stays valid). A blow **wakes** it: it slides and spins by its
 *    mass, then settles and is planted again.
 *  - `movable: false` props (cubicle walls, bookshelves) never slide, but can break.
 *  - Each blow deals damage; at 0 durability the prop **breaks** into pieces
 *    coloured by its material. `durability: null` props never break.
 *  - Items on a desk ride along with it, and fall to the floor when it breaks.
 */
export type PropBlow = 'strike' | 'kick' | 'knockback';

/** A charge's blow on something fragile: more than any such object can take, shoved like a heavy strike. */
const SMASH_DAMAGE = 10_000;
const SMASH_STRENGTH = 900;

export interface PropHit {
  readonly blow: PropBlow;
  /** Durability lost. */
  readonly damage: number;
  /** Impulse source: attack strength, or mass × speed for a knocked body. */
  readonly strength: number;
  /** Direction of the blow (unit vector); ignored when `origin` is set. */
  readonly direction: Vec2;
  /** An area blast: each prop is pushed straight away from this point. */
  readonly origin?: Vec2;
  /** Fire: flammable props catch alight (Inferno, spec §8.3). */
  readonly ignites?: boolean;
  /** The fighter (name) behind the blow, so a car they set alight blows up in their name. */
  readonly by?: string;
}

/** A car's explosion, for the scene to apply to the fighters (once): where, how far, and who started the fire. */
export interface PropBlast {
  readonly x: number;
  readonly y: number;
  readonly radiusM: number;
  /** Name of whoever set the car alight, or null. */
  readonly by: string | null;
}

export interface PropHitResult {
  readonly hit: number;
  readonly broke: number;
}

/** Something happened to a prop this step (for sounds and particles): a hit it survived, or a break. */
export interface PropEvent {
  readonly kind: 'hit' | 'break' | 'wreck' | 'explode';
  readonly material: Material;
  readonly x: number;
  readonly y: number;
  /** Height of the prop's middle, metres (items on desks sit higher). */
  readonly z: number;
  readonly dir: Vec2;
  /** Rough size of the prop, metres (bigger props make bigger bursts). */
  readonly sizeM: number;
  /** Which kind of prop (special breaks, e.g. an extinguisher bursts into foam). */
  readonly prop?: string;
  /** How hard the blow was, 0..1 (a jab ~0.15, a charge 1): louder, heavier sounds for harder hits. */
  readonly force?: number;
}

/**
 * One piece of furniture as the server has it, as `[index, x, y, angle, hp, flags]` (the index is its place in the arena's list; hp is -1 for a piece that
 * cannot break). Flags: 1 broken, 2 burning, 4 live (carried, flying or falling: each phone keeps its own simulation of it until it lands), 8 moving, 16 wrecked, 32 exploded.
 */
export type PropSnap = readonly [number, number, number, number, number, number];
export const PROP_BROKEN = 1;
export const PROP_BURNING = 2;
export const PROP_LIVE = 4;
export const PROP_MOVING = 8;
/** A car that has been wrecked (stands on as a burnt-out hulk), and one that has exploded: set once, never cleared. */
export const PROP_WRECKED = 16;
export const PROP_EXPLODED = 32;

export interface PropState {
  readonly index: number;
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly hp: number | null;
  readonly broken: boolean;
  readonly awake: boolean;
  readonly burning: boolean;
  readonly wrecked: boolean;
}

/** A piece behind the fighter counts as this much further away when choosing what to pick up. */
const BEHIND_PENALTY_M = 0.6;

/** How fast a landed piece tips onto the face it rests on, radians per second. */
const ROLL_SETTLE_RADPS = 7;
/** Downward pull on a loose piece's height, m/s². */
const FLIGHT_GRAVITY = 18;
/** A level throw falls this much slower, so it carries across the arena. */
const FLAT_GRAVITY_FACTOR = 0.3;

/**
 * The face a tumbling box comes to rest on: the nearest quarter turn (upright, either side, upside
 * down), so it keeps the orientation its momentum gave it rather than snapping upright.
 */
/** An angle wrapped into (−π, π]. */
export function wrapAngle(a: number): number {
  let r = a % (2 * Math.PI);
  if (r > Math.PI) r -= 2 * Math.PI;
  if (r <= -Math.PI) r += 2 * Math.PI;
  return r;
}

/**
 * How fast a thrown piece pitches over in flight: an even quarter turn (heavier pieces less) spread
 * over the time it is in the air, so every throw of the same piece turns the same way.
 */
export function throwRollRadPs(velocity: Vec2, heightM: number, upMps: number, massKg: number): number {
  const side = Math.sign(velocity.x - velocity.y) || 1;
  const up = Math.max(0, upMps);
  const airS = Math.max(0.15, (up + Math.sqrt(up * up + 4 * (FLIGHT_GRAVITY / 2) * heightM)) / FLIGHT_GRAVITY);
  const turn = (Math.PI / 2) * Math.min(1, Math.max(0.35, 1.15 - massKg / 80));
  return (side * turn) / airS;
}

export function restingRoll(roll: number): number {
  const q = Math.PI / 2;
  const k = Math.round(wrapAngle(roll) / q);
  return k * q === -Math.PI ? Math.PI : k * q;
}

/** Push per unit of blow strength (N·s). A heavy finisher (720) sends a 12 kg chair off at ~3 m/s. */
const IMPULSE_PER_STRENGTH = 0.05;
/** The heaviest prop the Ground Wall carries along; anything heavier makes that section of the wall break away. */
export const SHOVE_FULL_KG = 40;
/** A knocked-back body only damages the same prop again after this long (sliding along it is one blow). */
const REHIT_S = 0.3;
/** Planted again once slower than this for SETTLE_S. */
const SETTLE_SPEED_MPS = 0.06;
const SETTLE_S = 0.3;
/** Materials that catch fire, and how fast a burning prop loses durability. */
const FLAMMABLE: ReadonlySet<Material> = new Set(['wood', 'fabric', 'paper', 'plant']);
const BURN_DPS = 14;

/**
 * How each material breaks up (owner, 11/11/2026: "realistic destruction"):
 * wood into long splinters, metal into a few bent plates, glass into many
 * small shards, plastic into chunks, fabric into foam lumps.
 */
const BREAKUP: Record<
  Material,
  { min: number; max: number; speed: number; shape: 'rect' | 'shard'; size: (w: number, d: number, i: number) => Vec2 }
> = {
  wood: {
    min: 5,
    max: 9,
    speed: 1,
    shape: 'rect',
    size: (w, _d, i) => ({ x: Math.min(0.3, 0.12 + w / 8) * (1 + (i % 3) * 0.25), y: 0.035 }),
  },
  metal: {
    min: 3,
    max: 5,
    speed: 0.8,
    shape: 'rect',
    size: (w, d, i) => ({ x: Math.min(0.2, w / 3) * (0.8 + (i % 2) * 0.3), y: Math.min(0.14, d / 3) }),
  },
  glass: {
    min: 8,
    max: 12,
    speed: 1.3,
    shape: 'shard',
    size: (_w, _d, i) => ({ x: 0.04 + (i % 3) * 0.025, y: 0.03 + (i % 2) * 0.02 }),
  },
  plastic: {
    min: 5,
    max: 8,
    speed: 1.1,
    shape: 'rect',
    size: (w, _d, i) => ({ x: Math.min(0.12, 0.05 + w / 10) * (1 + (i % 2) * 0.4), y: 0.05 }),
  },
  ceramic: {
    min: 4,
    max: 6,
    speed: 1.2,
    shape: 'shard',
    size: (_w, _d, i) => ({ x: 0.035 + (i % 2) * 0.015, y: 0.03 }),
  },
  fabric: { min: 4, max: 7, speed: 0.8, shape: 'rect', size: (_w, _d, i) => ({ x: 0.08 + (i % 3) * 0.02, y: 0.06 }) },
  plant: { min: 5, max: 8, speed: 0.9, shape: 'shard', size: (_w, _d, i) => ({ x: 0.06 + (i % 2) * 0.03, y: 0.03 }) },
  paper: { min: 4, max: 7, speed: 0.7, shape: 'rect', size: () => ({ x: 0.07, y: 0.05 }) },
  stone: { min: 4, max: 7, speed: 0.8, shape: 'rect', size: (_w, _d, i) => ({ x: 0.09 + (i % 2) * 0.04, y: 0.07 }) },
};
const BURN_S = 5;
/** A fire thrower's object burns this long (visible flames in flight; flammable ones keep burning). */
const FIRE_THROW_BURN_S = 1.5;

export const MATERIAL_COLOURS: Record<Material, number> = {
  wood: 0x9c7446,
  metal: 0x8b93a1,
  glass: 0xbfe6ff,
  plastic: 0x3a3f4a,
  plant: 0x4f8a3c,
  paper: 0xe8e2d0,
  fabric: 0x4a5a78,
  stone: 0x9aa0a8,
  ceramic: 0xf2f2f2,
};

export class ArenaProp {
  hp: number | null;
  broken = false;
  /** Switched off for a moment (a parkour pad that has vanished): no top to stand on, no collision, not drawn. */
  phased = false;
  /** About to vanish: drawn flickering. */
  blink = false;
  awake = false;
  /** Fell off its (broken) parent: now a loose piece on the floor. */
  looseFall: { heightM: number; vz: number } | null = null;
  /** Thrown level and fast (Bohemeth's Spin Cycle): it falls slowly and does not tumble until it lands. */
  flat = false;
  /** Seconds of fire left (flammable props hit by fire). */
  burnS = 0;
  /** A car shot to pieces: still standing as a hulk (a wreck takes no more blows and cannot be lifted). */
  wrecked = false;
  /** A car that has blown up: it can never explode again. */
  exploded = false;
  /** How long an explosive prop has been alight. */
  fuseS = 0;
  /** Who set it alight last (the blast is credited to them), a fighter name, or null. */
  igniter: string | null = null;
  /** Carried overhead (Phase 7): where it is, and who holds it. */
  held: { x: number; y: number; heightM: number } | null = null;
  carrier: number | null = null;
  /** In flight after a throw: who threw it and which fighters it has already hit. */
  flight: { by: number; hit: Set<number>; power: number; fire: boolean } | null = null;
  /** Currently flying above furniture height (passes over desks and chairs). */
  flyingHigh = false;
  /**
   * Tumble (owner, 12/11/2026: thrown furniture "should naturally rotate, tumble and fall based on
   * their momentum ... not automatically land perfectly upright"): how far it has rolled over about
   * a horizontal axis, radians (0 upright, ±π/2 on its side, π upside down; the sign is the screen
   * side it rolls towards), and how fast it is rolling. Kept once it comes to rest.
   */
  roll = 0;
  rollVel = 0;
  /** How far a burning explosive prop is towards blowing up, 0..1 (the flames grow with it). */
  get fuseRatio(): number {
    return this.kind.explosive ? Math.min(1, this.fuseS / CAR_EXPLOSION.fuseS) : 0;
  }
  /** Lying on its side or upside down (it no longer offers its top to stand on). */
  get toppled(): boolean {
    return Math.abs(this.roll) > 0.2;
  }
  private settleS = 0;
  private lastHitS = -Infinity;

  constructor(
    readonly index: number,
    readonly placement: PropPlacement,
    readonly kind: PropKind,
    /** Physics body for solid floor props and for items that fell loose. */
    public body: RigidBody | null,
    /** The prop this one sits on (desk items), with its offset from it at rest. */
    readonly parent: ArenaProp | null,
    readonly offset: Vec2,
  ) {
    this.hp = kind.durability;
  }

  get size(): { w: number; d: number; h: number } {
    return footprint(this.placement);
  }

  /** Current centre and rotation (riding along with the parent for desk items). */
  get pose(): { x: number; y: number; angle: number } {
    if (this.held) return { x: this.held.x, y: this.held.y, angle: 0 };
    if (this.body) {
      const p = this.body.translation();
      return { x: p.x, y: p.y, angle: this.body.rotation() };
    }
    if (this.parent && !this.parent.broken) {
      const p = this.parent.pose;
      const c = Math.cos(p.angle);
      const s = Math.sin(p.angle);
      return {
        x: p.x + this.offset.x * c - this.offset.y * s,
        y: p.y + this.offset.x * s + this.offset.y * c,
        angle: p.angle,
      };
    }
    return { x: this.placement.x, y: this.placement.y, angle: 0 };
  }

  /** Axis-aligned bounds at the current position (rotation ignored: close enough for hits). */
  get rect(): { x0: number; y0: number; x1: number; y1: number } {
    const { x, y } = this.pose;
    const { w, d } = this.size;
    return { x0: x - w / 2, y0: y - d / 2, x1: x + w / 2, y1: y + d / 2 };
  }

  /** Can be struck: a standing floor prop with a body. */
  get hittable(): boolean {
    if (this.broken || this.wrecked || this.kind.decal || this.looseFall !== null || this.held !== null) return false;
    // Floor props with a body, and items still sitting on a standing desk (monitors, keyboards, cups).
    return this.body !== null || (this.parent !== null && !this.parent.broken);
  }

  canTakeHit(nowS: number): boolean {
    return nowS - this.lastHitS >= REHIT_S;
  }

  markHit(nowS: number): void {
    this.lastHitS = nowS;
  }

  /** Track settling; returns true when it should be planted again. */
  settle(stepS: number): boolean {
    if (!this.awake || !this.body) return false;
    const v = this.body.linvel();
    const moving = Math.hypot(v.x, v.y) > SETTLE_SPEED_MPS || Math.abs(this.body.angvel()) > 0.1;
    this.settleS = moving ? 0 : this.settleS + stepS;
    return this.settleS >= SETTLE_S;
  }

  resetSettle(): void {
    this.settleS = 0;
  }
}

export class ArenaProps {
  readonly props: ArenaProp[] = [];
  readonly debris: Debris;
  /** Hits and breaks since the last drain (presentation). */
  private readonly pending: PropEvent[] = [];
  /** Explosions since the last drain: the scene hurts the fighters in each (once). */
  private readonly blasts: PropBlast[] = [];
  private timeS = 0;
  /** An online client: the server decides wrecks and explosions (they arrive in `applySync`), this phone only draws the fire. */
  replica = false;

  constructor(
    arena: ArenaLayout,
    private readonly physics: PhysicsWorld,
  ) {
    this.debris = new Debris(physics);
    // Floor props first, so desk items can find the prop they sit on.
    const floor: ArenaProp[] = [];
    arena.props.forEach((p, index) => {
      const kind = kindOf(p.kind);
      if ((p.elevationM ?? 0) > 0 || kind.decal || !kind.solid) return;
      const f = footprint(p);
      const body = physics.addPropBody({
        position: { x: p.x, y: p.y },
        halfExtents: { x: f.w / 2, y: f.d / 2 },
        massKg: kind.massKg,
        low: kind.shotsPassOver,
        hurdle: isHurdle(p.kind),
        fragile: isFragile(p.kind),
      });
      floor.push(new ArenaProp(index, p, kind, body, null, { x: 0, y: 0 }));
    });
    this.props.push(...floor);
    arena.props.forEach((p, index) => {
      if ((p.elevationM ?? 0) === 0) return;
      const parent = floor.find((q) => {
        const r = q.rect;
        return p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
      });
      const offset = parent ? { x: p.x - parent.placement.x, y: p.y - parent.placement.y } : { x: 0, y: 0 };
      this.props.push(new ArenaProp(index, p, kindOf(p.kind), null, parent ?? null, offset));
    });
  }

  /** A strike's hit area (a capsule, tested by the caller's shape test) against every standing prop. */
  hitWhere(
    touches: (rect: ArenaProp['rect']) => boolean,
    hit: PropHit,
    only?: (prop: ArenaProp) => boolean,
  ): PropHitResult {
    let n = 0;
    let broke = 0;
    for (const prop of this.props) {
      if (!prop.hittable || !touches(prop.rect) || (only && !only(prop))) continue;
      // Strikes land once per attack already; a sliding body touching for several steps is one blow.
      if (hit.blow === 'knockback' && !prop.canTakeHit(this.timeS)) continue;
      n++;
      // Time Stop: the blow is recorded against the prop, not applied; it lands when time resumes.
      if (this.frozen) {
        this.held.push({ prop, hit });
        continue;
      }
      if (this.applyHit(prop, hit)) broke++;
    }
    return { hit: n, broke };
  }

  /** A charging beast goes through every fragile object it touches: each breaks at once, with its usual pieces and sound. */
  smash(touches: (rect: ArenaProp['rect']) => boolean, direction: Vec2, by: string): void {
    this.hitWhere(touches, { blow: 'strike', damage: SMASH_DAMAGE, strength: SMASH_STRENGTH, direction, by }, (p) =>
      isFragile(p.placement.kind),
    );
  }

  /**
   * Standing in a fire (a trail, a pool of flame) sets a car alight: every car whose body touches the circle catches, once. Ordinary furniture is left alone,
   * so a fire trail changes nothing in the arenas that have no car. Server only (a phone shows the flames the server reports).
   */
  igniteWhere(touches: (rect: ArenaProp['rect']) => boolean, by: string): void {
    if (this.replica || this.frozen) return;
    for (const prop of this.props) {
      if (!prop.kind.explosive || !prop.hittable || prop.burnS > 0 || !touches(prop.rect)) continue;
      prop.fuseS = 0;
      prop.burnS = BURN_S;
      prop.igniter = by;
    }
  }

  /**
   * Brock's sliding Ground Wall meets furniture (owner, 12/12/2026): a movable prop light enough (up to `SHOVE_FULL_KG`) is carried along at the
   * wall's speed; anything heavier or fixed stays put, and comes back (centre and radius) so the wall can break that section away.
   */
  shove(
    touches: (rect: ArenaProp['rect']) => boolean,
    dir: Vec2,
    speedMps: number,
  ): { x: number; y: number; r: number }[] {
    const stays: { x: number; y: number; r: number }[] = [];
    if (this.frozen) return stays;
    for (const prop of this.props) {
      if (!prop.hittable || !prop.body || !touches(prop.rect)) continue;
      const { x, y } = prop.pose;
      const r = Math.max(prop.size.w, prop.size.d) / 2;
      if (!prop.kind.movable || prop.kind.massKg > SHOVE_FULL_KG) {
        stays.push({ x, y, r });
        continue;
      }
      if (!prop.awake) {
        prop.awake = true;
        this.physics.setPropAwake(prop.body, true);
      }
      prop.resetSettle();
      prop.body.setLinvel({ x: dir.x * speedMps, y: dir.y * speedMps }, true);
    }
    return stays;
  }

  /**
   * Heavy stone comes down on furniture (Brock's Boulder Snare): every prop touching it that is light enough to be shoved (movable, at most `SHOVE_FULL_KG`)
   * is broken outright; heavier or fixed furniture is left standing. Returns how many broke.
   */
  crush(touches: (rect: ArenaProp['rect']) => boolean, by: string): number {
    if (this.frozen) return 0;
    let broke = 0;
    for (const prop of this.props) {
      if (!prop.hittable || !prop.kind.movable || prop.kind.massKg > SHOVE_FULL_KG || !touches(prop.rect)) continue;
      if (this.applyHit(prop, { blow: 'strike', damage: 1e6, strength: 0, direction: { x: 0, y: 1 }, by })) broke++;
    }
    return broke;
  }

  /** True while time is stopped: blows are held, not applied (see `freeze`). */
  private frozen = false;
  private readonly held: { prop: ArenaProp; hit: PropHit }[] = [];

  /** Time Stop begins: nothing changes, but every blow struck is remembered with the prop it struck. */
  freeze(): void {
    this.frozen = true;
  }

  /** Time resumes: every held blow lands now, in the order it was struck. Returns how many props broke. */
  thaw(): number {
    this.frozen = false;
    let broke = 0;
    for (const h of this.held.splice(0, this.held.length)) if (!h.prop.broken && this.applyHit(h.prop, h.hit)) broke++;
    return broke;
  }

  /** How many blows are being held (presentation: marks over the frozen furniture). */
  get heldBlows(): number {
    return this.held.length;
  }

  /** A magnet's tug: loose metal props within `radiusM` of `at` are drawn toward it (one step's worth of `strength`). */
  attract(at: Vec2, radiusM: number, strength: number): void {
    for (const prop of this.props) {
      const body = prop.body;
      if (prop.broken || !body || prop.held || prop.kind.material !== 'metal' || !prop.kind.movable) continue;
      const pose = prop.pose;
      const dx = at.x - pose.x;
      const dy = at.y - pose.y;
      const dist = Math.hypot(dx, dy);
      if (dist > radiusM || dist < 0.3) continue;
      if (!prop.awake) {
        prop.awake = true;
        this.physics.setPropAwake(body, true);
      }
      prop.resetSettle();
      const j = strength * IMPULSE_PER_STRENGTH;
      body.applyImpulse({ x: (dx / dist) * j, y: (dy / dist) * j }, true);
    }
  }

  update(stepS: number): void {
    this.timeS += stepS;
    for (const prop of this.props) {
      if (prop.burnS > 0 && !prop.broken && prop.kind.explosive) this.burnExplosive(prop, stepS);
      else if (prop.burnS > 0 && !prop.broken) {
        prop.burnS = Math.max(0, prop.burnS - stepS);
        if (prop.hp !== null) {
          prop.hp = Math.max(0, prop.hp - BURN_DPS * stepS);
          if (prop.hp === 0) {
            prop.burnS = 0;
            this.shatter(prop, { blow: 'strike', damage: 0, strength: 150, direction: { x: 0, y: 1 } });
          }
        }
      }
      if (prop.looseFall) {
        const f = prop.looseFall;
        const high = f.heightM > THROWING.overFurnitureM;
        if (prop.body && high !== prop.flyingHigh) {
          prop.flyingHigh = high;
          this.physics.setFlyingHigh(prop.body, high);
        }
        if (f.heightM > 0 || f.vz > 0) {
          f.vz -= FLIGHT_GRAVITY * (prop.flat ? FLAT_GRAVITY_FACTOR : 1) * stepS;
          f.heightM = Math.max(0, f.heightM + f.vz * stepS);
          prop.roll += prop.rollVel * stepS; // tumbling through the air
          if (f.heightM === 0 && f.vz < 0) this.land(prop);
        } else if (prop.rollVel !== 0) {
          // On the floor: it tips over onto whichever face it was closest to and lies there.
          const rest = restingRoll(prop.roll);
          const step = Math.sign(rest - prop.roll) * ROLL_SETTLE_RADPS * stepS;
          if (Math.abs(rest - prop.roll) <= Math.abs(step)) {
            prop.roll = rest;
            prop.rollVel = 0;
          } else prop.roll += step;
        }
        // A thrown object stops being dangerous once it has slowed down on the floor.
        if (f.heightM === 0 && prop.flight && prop.body) {
          const v = prop.body.linvel();
          if (Math.hypot(v.x, v.y) < THROWING.hitMinSpeedMps) prop.flight = null;
        }
        // Thrown or dropped furniture becomes furniture again once it has come to rest.
        if (f.heightM === 0 && !prop.flight && prop.kind.solid && prop.body && !prop.broken) {
          const v = prop.body.linvel();
          if (Math.hypot(v.x, v.y) < 0.15) this.replant(prop);
        }
      }
      if (prop.body && prop.settle(stepS) && !prop.looseFall) {
        prop.awake = false;
        this.physics.setPropAwake(prop.body, false);
      }
    }
    this.debris.update(stepS);
  }

  // ---------------- Pickup, carry and throw (Phase 7, REQ-PHY-8..10) ----------------

  /**
   * The throwable object nearest a fighter's feet within reach, or null. Pieces in front are
   * preferred, but one behind can be grabbed too (owner, 12/11/2026: fighters face their locked-on
   * opponent while moving, so what they reach for is often to the side or behind). Standing furniture, items on desks and loose items lying on the floor all count.
   */
  pickupCandidate(
    x: number,
    y: number,
    aim: { readonly x: number; readonly y: number },
    reachM: number,
    behindM: number,
    /** The fighter's lifting limit (Stats Profile `objects.maxLiftKg`). */
    maxLiftKg = Number.POSITIVE_INFINITY,
    /** Strong enough to lift movable furniture too (Stats Profile `objects.liftsFurniture`). */
    liftsFurniture = false,
  ): ArenaProp | null {
    let best: ArenaProp | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const prop of this.props) {
      const liftable =
        prop.kind.throwable ||
        (liftsFurniture &&
          (prop.kind.movable || prop.kind.carriable === true) &&
          (prop.placement.elevationM ?? 0) === 0);
      if (!liftable || prop.broken || prop.wrecked || prop.held || prop.flight || prop.kind.decal) continue;
      if (prop.kind.explosive && prop.burnS > 0) continue; // nobody picks up a burning car
      // Heavy ruins (columns, arch pieces, blocks) are carried whatever they weigh; everything else obeys the lifting limit.
      if (prop.kind.massKg > maxLiftKg && prop.kind.carriable !== true) continue;
      const loose = prop.looseFall;
      if (loose && (loose.heightM > 0 || (prop.body && Math.hypot(prop.body.linvel().x, prop.body.linvel().y) > 0.5)))
        continue;
      const r = prop.rect;
      const dx = Math.max(r.x0 - x, 0, x - r.x1);
      const dy = Math.max(r.y0 - y, 0, y - r.y1);
      const d = Math.hypot(dx, dy);
      const cx = (r.x0 + r.x1) / 2;
      const cy = (r.y0 + r.y1) / 2;
      if (d > reachM) continue;
      const behind = (cx - x) * aim.x + (cy - y) * aim.y < -behindM;
      const score = d + (behind ? BEHIND_PENALTY_M : 0);
      if (score < bestD) {
        best = prop;
        bestD = score;
      }
    }
    return best;
  }

  /** Lift it overhead: it stops being furniture (no collider) until thrown or put down. */
  pickUp(prop: ArenaProp, carrier: number, at: { x: number; y: number; heightM: number }): void {
    if (prop.body) this.physics.removeBody(prop.body);
    prop.body = null;
    prop.awake = false;
    prop.looseFall = null;
    // Lifted again after a fall it was lying on its side: held overhead it is upright, or its drawing would be lifted sideways along the tilt (owner, 12/12/2026).
    prop.roll = 0;
    prop.rollVel = 0;
    prop.flat = false;
    prop.burnS = 0;
    prop.carrier = carrier;
    prop.held = { ...at };
  }

  /** Follow the carrier. */
  carry(prop: ArenaProp, at: { x: number; y: number; heightM: number }): void {
    if (prop.held) Object.assign(prop.held, at);
  }

  /**
   * Let go of it: thrown (a flight that can hit fighters) or put down (`velocity` near zero).
   * It flies as a physical body that bounces off walls and furniture, under a height arc.
   */
  release(
    prop: ArenaProp,
    velocity: Vec2,
    heightM: number,
    upMps: number,
    thrown: boolean,
    style: { power: number; fire: boolean; flat?: boolean } = { power: 1, fire: false },
  ): void {
    const from = prop.held;
    if (!from) return;
    const { w, d } = prop.size;
    prop.held = null;
    prop.body = this.physics.addDebris({
      position: { x: from.x, y: from.y },
      halfExtents: { x: Math.max(0.05, w / 2), y: Math.max(0.05, d / 2) },
      velocity,
      // No spin of its own (owner, 12/11/2026: no random spinning): any turn on the floor comes
      // from what it hits.
      spin: 0,
      massKg: Math.max(0.1, prop.kind.massKg),
    });
    // Thrown things travel far: less floor drag while airborne (restored once it lands).
    if (thrown) prop.body.setLinearDamping(THROWING.airDamping);
    // Owner, 12/11/2026: a steady, intentional arc. Released from overhead, it pitches forward a
    // little over the whole flight (at most a quarter turn, less for heavy pieces), never spinning
    // freely; it turns toward the side of the screen it is thrown to. Put down: no turn at all.
    prop.flat = thrown && style.flat === true;
    prop.rollVel = thrown && !prop.flat ? throwRollRadPs(velocity, heightM, upMps, prop.kind.massKg) : 0;
    prop.looseFall = { heightM, vz: upMps };
    // Released from overhead it already clears furniture (owner, 08/12/2026: a throw over a desk right in front must not hit the desk on the first step).
    prop.flyingHigh = heightM > THROWING.overFurnitureM;
    this.physics.setFlyingHigh(prop.body, prop.flyingHigh);
    prop.flight =
      thrown && prop.carrier !== null
        ? { by: prop.carrier, hit: new Set(), power: style.power, fire: style.fire }
        : null;
    // A fire thrower's throw catches alight (flammable things keep burning after it lands).
    if (thrown && style.fire) prop.burnS = Math.max(prop.burnS, FIRE_THROW_BURN_S);
    prop.carrier = null;
  }

  /** Objects flying low and fast enough to hurt (the scene tests them against fighters). */
  get flying(): ArenaProp[] {
    return this.props.filter((p) => p.flight !== null && p.body !== null && !p.broken);
  }

  /**
   * A thrown object struck a fighter: it takes damage (it may break) and bounces back off them.
   * Returns true if it broke.
   */
  thrownHit(prop: ArenaProp, fighterId: number, damage: number, dir: Vec2): boolean {
    prop.flight?.hit.add(fighterId);
    const broke = this.applyHit(prop, {
      blow: 'knockback',
      damage,
      strength: 0,
      direction: dir,
      ignites: prop.flight?.fire ?? false,
    });
    const body = prop.body;
    if (!broke && body) {
      const v = body.linvel();
      body.setLinvel({ x: -v.x * 0.25, y: -v.y * 0.25 }, true);
    }
    return broke;
  }

  /** Explosions since the last call (the scene hurts and throws the fighters caught in each, once). */
  drainBlasts(): PropBlast[] {
    return this.blasts.splice(0, this.blasts.length);
  }

  /** Hits and breaks since the last call (sounds, sparks, dust). */
  drainEvents(): PropEvent[] {
    return this.pending.splice(0, this.pending.length);
  }

  /** Online: each piece's state as the server sends it (see `PropSnap`), rounded; only the pieces whose key differs from `known` (by index) are listed. */
  syncSnaps(known: Map<number, string>): PropSnap[] {
    const out: PropSnap[] = [];
    for (const p of this.props) {
      const pose = p.pose;
      const live = p.held !== null || p.flight !== null || p.looseFall !== null;
      const moving = p.awake && p.body !== null;
      const flags =
        (p.broken ? PROP_BROKEN : 0) |
        (p.burnS > 0 ? PROP_BURNING : 0) |
        (live ? PROP_LIVE : 0) |
        (moving ? PROP_MOVING : 0) |
        (p.wrecked ? PROP_WRECKED : 0) |
        (p.exploded ? PROP_EXPLODED : 0);
      const snap: PropSnap = [
        p.index,
        Math.round(pose.x * 100) / 100,
        Math.round(pose.y * 100) / 100,
        Math.round(pose.angle * 100) / 100,
        p.hp === null ? -1 : Math.round(p.hp),
        flags,
      ];
      const key = snap.slice(1).join(',');
      if (known.get(p.index) === key) continue;
      known.set(p.index, key);
      out.push(snap);
    }
    return out;
  }

  /**
   * Online client: take the server's word for one piece of furniture. A piece the server broke breaks here; a piece in flight, carried or falling keeps
   * this phone's own simulation (it lands where the next snapshot says); every other piece is put where the server has it, and held still if the server
   * has it at rest.
   */
  applySync(s: PropSnap): void {
    const [index, x, y, angle, hp, flags] = s;
    const prop = this.props.find((p) => p.index === index);
    if (!prop || prop.broken) return;
    if (flags & PROP_BROKEN) {
      this.pending.push({
        kind: 'break',
        prop: prop.placement.kind,
        material: prop.kind.material,
        x: prop.pose.x,
        y: prop.pose.y,
        z: (prop.placement.elevationM ?? 0) + prop.size.h / 2,
        dir: { x: 0, y: 1 },
        sizeM: Math.max(prop.size.w, prop.size.d, prop.size.h),
      });
      this.shatter(prop, { blow: 'strike', damage: 0, strength: 150, direction: { x: 0, y: 1 } });
      return;
    }
    if (hp >= 0 && prop.hp !== null) prop.hp = Math.min(prop.hp, hp);
    if (flags & PROP_BURNING && prop.burnS === 0 && (FLAMMABLE.has(prop.kind.material) || prop.kind.explosive))
      prop.burnS = BURN_S;
    if (prop.kind.explosive && !(flags & PROP_BURNING)) prop.burnS = 0; // the server put it out (or it blew up)
    if (flags & PROP_EXPLODED && !prop.exploded) this.blowUp(prop);
    else if (flags & PROP_WRECKED && !prop.wrecked)
      this.wreck(prop, { blow: 'strike', damage: 0, strength: 300, direction: { x: 0, y: 1 } });
    const body = prop.body;
    if (flags & PROP_LIVE || !body || prop.held || prop.flight || prop.looseFall) return;
    const now = prop.pose;
    const off = Math.hypot(x - now.x, y - now.y);
    const turn = Math.abs(wrapAngle(angle - now.angle));
    if (off > 0.03 || turn > 0.03) {
      body.setTranslation({ x, y }, true);
      body.setRotation(angle, true);
      prop.resetSettle();
    }
    if (flags & PROP_MOVING) {
      if (!prop.awake) {
        prop.awake = true;
        this.physics.setPropAwake(body, true);
      }
    } else {
      body.setLinvel({ x: 0, y: 0 }, true);
      body.setAngvel(0, true);
      if (prop.awake) {
        prop.awake = false;
        this.physics.setPropAwake(body, false);
      }
    }
  }

  get states(): PropState[] {
    return this.props.map((p) => {
      const pose = p.pose;
      return {
        index: p.index,
        kind: p.placement.kind,
        x: pose.x,
        y: pose.y,
        angle: pose.angle,
        hp: p.hp,
        broken: p.broken,
        awake: p.awake,
        burning: p.burnS > 0,
        wrecked: p.wrecked,
      };
    });
  }

  /** A burning car: the fire never dies down by itself; it burns the paint, the car falls apart under it, and at the end of the fuse it blows up (server only). */
  private burnExplosive(prop: ArenaProp, stepS: number): void {
    prop.burnS = BURN_S; // alight until it explodes
    prop.fuseS += stepS;
    if (this.replica || prop.exploded) return;
    if (prop.hp !== null && prop.hp > 0) {
      prop.hp = Math.max(0, prop.hp - BURN_DPS * stepS);
      if (prop.hp === 0) this.wreck(prop, { blow: 'strike', damage: 0, strength: 200, direction: { x: 0, y: 1 } });
    }
    if (prop.fuseS >= CAR_EXPLOSION.fuseS) this.blowUp(prop);
  }

  /** The car is shot to pieces: panels and glass fly off and what is left stands on as a hulk (no more blows, no more lifting). */
  private wreck(prop: ArenaProp, hit: PropHit): void {
    if (prop.wrecked) return;
    prop.wrecked = true;
    prop.hp = 0;
    const at = prop.pose;
    this.pending.push({
      kind: 'wreck',
      prop: prop.placement.kind,
      material: prop.kind.material,
      x: at.x,
      y: at.y,
      z: prop.size.h / 2,
      dir: hit.direction,
      sizeM: Math.max(prop.size.w, prop.size.d, prop.size.h),
    });
    this.scatter(prop, hit, 'metal', 0.7);
    this.scatter(prop, hit, 'glass', 1);
    if (prop.body && prop.awake) {
      prop.awake = false;
      this.physics.setPropAwake(prop.body, false);
    }
  }

  /** The explosion: once only. The server hands the blast to the scene (fighters hurt and thrown by distance); nearby furniture and cars are hit and set alight. */
  private blowUp(prop: ArenaProp): void {
    if (prop.exploded) return;
    prop.exploded = true;
    prop.burnS = 0;
    prop.fuseS = 0;
    if (!prop.wrecked) this.wreck(prop, { blow: 'strike', damage: 0, strength: 600, direction: { x: 0, y: 1 } });
    const at = prop.pose;
    const r = CAR_EXPLOSION.radiusM;
    this.pending.push({
      kind: 'explode',
      prop: prop.placement.kind,
      material: prop.kind.material,
      x: at.x,
      y: at.y,
      z: prop.size.h / 2,
      dir: { x: 0, y: 1 },
      sizeM: r,
    });
    if (this.replica) return;
    this.blasts.push({ x: at.x, y: at.y, radiusM: r, by: prop.igniter });
    for (const other of this.props) {
      if (other === prop || !other.hittable) continue;
      const o = other.pose;
      const dist = Math.hypot(o.x - at.x, o.y - at.y);
      if (dist > r + Math.max(other.size.w, other.size.d) / 2) continue;
      const falloff = Math.max(0, 1 - dist / (r + 0.01));
      this.applyHit(other, {
        blow: 'knockback',
        damage: CAR_EXPLOSION.propDamage * (0.25 + 0.75 * falloff),
        strength: 900 * (0.3 + falloff),
        direction: { x: 0, y: 1 },
        origin: at,
        ignites: true,
        ...(prop.igniter !== null ? { by: prop.igniter } : {}),
      });
    }
  }

  /** It hit the floor: anything thrown breaks there (or, if unbreakable, stops flying). */
  private land(prop: ArenaProp): void {
    // Landing ends the free tumble: from here it settles onto its nearest face (see update). Whole
    // turns made in the air are dropped, so it tips the short way onto that face.
    if (prop.rollVel !== 0) {
      prop.roll = wrapAngle(prop.roll);
      prop.rollVel = Math.sign(prop.rollVel) * 1e-3;
    }
    prop.flat = false;
    const body = prop.body;
    const v = body ? body.linvel() : { x: 0, y: 0 };
    const along = Math.hypot(v.x, v.y);
    if (body) body.setLinearDamping(2.2); // floor friction again (it can still skid into someone)
    if (!prop.flight) return;
    const dir = along > 0.01 ? { x: v.x / along, y: v.y / along } : { x: 0, y: 1 };
    // Anything thrown breaks where it lands (owner, 13/11/2026: "once the furniture is thrown it
    // should break"); only pieces that can never break (no durability) survive the throw.
    if (prop.hp !== null && prop.hp > 0) {
      this.applyHit(prop, { blow: 'knockback', damage: prop.hp, strength: 0, direction: dir });
      return;
    }
    this.pending.push({
      kind: 'hit',
      material: prop.kind.material,
      x: prop.pose.x,
      y: prop.pose.y,
      z: 0,
      dir,
      sizeM: Math.max(prop.size.w, prop.size.d, prop.size.h),
    });
  }

  /** Back to a planted piece of furniture where it came to rest. */
  private replant(prop: ArenaProp): void {
    const at = prop.pose;
    if (prop.body) this.physics.removeBody(prop.body);
    const { w, d } = prop.size;
    // It stays exactly where and how it came to rest: no upright reset (owner, 12/11/2026).
    prop.body = this.physics.addPropBody({
      position: { x: at.x, y: at.y },
      halfExtents: { x: w / 2, y: d / 2 },
      massKg: prop.kind.massKg,
      angleRad: at.angle,
      low: prop.kind.shotsPassOver,
      hurdle: isHurdle(prop.placement.kind),
      fragile: isFragile(prop.placement.kind),
    });
    prop.roll = restingRoll(prop.roll);
    prop.rollVel = 0;
    prop.looseFall = null;
    prop.awake = false;
  }

  /** Returns true if this hit broke the prop. */
  private applyHit(prop: ArenaProp, propHit: PropHit): boolean {
    prop.markHit(this.timeS);
    let hit = propHit;
    if (hit.origin) {
      const { x, y } = prop.pose;
      const dx = x - hit.origin.x;
      const dy = y - hit.origin.y;
      const len = Math.hypot(dx, dy) || 1;
      hit = { ...hit, direction: { x: dx / len, y: dy / len } };
    }
    if (hit.ignites && FLAMMABLE.has(prop.kind.material)) prop.burnS = BURN_S;
    // A car catches on server-side only (a phone shows the flames the server reports); a blow that sets it alight is remembered for the blast's credit.
    if (hit.ignites && prop.kind.explosive && !this.replica && !prop.exploded) {
      if (prop.burnS === 0) prop.fuseS = 0;
      prop.burnS = BURN_S;
      if (hit.by !== undefined) prop.igniter = hit.by;
    }
    const evAt = () => {
      const p = prop.pose;
      return { x: p.x, y: p.y, z: (prop.placement.elevationM ?? 0) + prop.size.h / 2 };
    };
    if (prop.hp !== null) {
      prop.hp = Math.max(0, prop.hp - hit.damage * MATERIAL_TOUGHNESS[prop.kind.material]);
      // A wrecking prop never breaks away: on a phone it waits for the server to say so (down to a sliver of durability).
      if (prop.hp === 0 && prop.kind.wrecks) {
        if (this.replica) prop.hp = 1;
        else {
          this.wreck(prop, hit);
          return false;
        }
      } else if (prop.hp === 0) {
        this.pending.push({
          kind: 'break',
          prop: prop.placement.kind,
          material: prop.kind.material,
          ...evAt(),
          dir: hit.direction,
          sizeM: Math.max(prop.size.w, prop.size.d, prop.size.h),
        });
        this.shatter(prop, hit);
        return true;
      }
    }
    if (hit.blow !== 'knockback' || prop.canTakeHit(this.timeS)) {
      this.pending.push({
        kind: 'hit',
        material: prop.kind.material,
        ...evAt(),
        dir: hit.direction,
        sizeM: Math.max(prop.size.w, prop.size.d, prop.size.h),
        force: Math.min(1, hit.strength / 2000),
      });
    }
    // An item on a desk that survives the blow is knocked off it.
    if (!prop.body && prop.parent && prop.kind.movable) {
      this.knockOff(prop, hit);
      return false;
    }
    const body = prop.body;
    if (!body || !prop.kind.movable) return false;
    if (!prop.awake) {
      prop.awake = true;
      this.physics.setPropAwake(body, true);
    }
    prop.resetSettle();
    const j = hit.strength * IMPULSE_PER_STRENGTH;
    body.applyImpulse({ x: hit.direction.x * j, y: hit.direction.y * j }, true);
    // A little spin, off-centre like a real shove; alternating sides keeps it deterministic.
    const spin = (prop.index % 2 ? 1 : -1) * j * 0.12 * Math.max(prop.size.w, prop.size.d);
    body.applyTorqueImpulse(spin, true);
    return false;
  }

  /** A desk item that survived a blow flies off the desk and falls to the floor. */
  private knockOff(item: ArenaProp, hit: PropHit): void {
    const at = item.pose;
    const iw = item.size;
    const speed = Math.min(6, (hit.strength * IMPULSE_PER_STRENGTH) / Math.max(0.3, item.kind.massKg));
    item.body = this.physics.addDebris({
      position: { x: at.x, y: at.y },
      halfExtents: { x: Math.max(0.04, iw.w / 2), y: Math.max(0.04, iw.d / 2) },
      velocity: { x: hit.direction.x * speed, y: hit.direction.y * speed + 0.2 },
      spin: (item.index % 2 ? 1 : -1) * 6,
      massKg: Math.max(0.1, item.kind.massKg),
    });
    item.looseFall = { heightM: item.placement.elevationM ?? 0, vz: 1.6 };
  }

  /** A burst of `material` pieces thrown out from a prop (`scale` of its usual count: a wreck loses panels and glass, not everything). */
  private scatter(prop: ArenaProp, hit: PropHit, material: Material, scale: number, pose = prop.pose): void {
    const lift = prop.placement.elevationM ?? 0;
    const { w, d, h } = prop.size;
    const look = BREAKUP[material];
    const count = Math.max(
      2,
      Math.round(Math.max(look.min, Math.min(look.max, Math.round(w * d * 6) + look.min)) * scale),
    );
    const power = Math.min(2, 0.6 + hit.strength / 600);
    const colour = MATERIAL_COLOURS[material];
    for (let i = 0; i < count; i++) {
      const f = (i + 0.5) / count - 0.5; // -0.5..0.5 across the prop
      const speed = (2.5 + ((i * 37) % 5) * 0.6) * power * look.speed;
      const side = f * 3;
      const size = look.size(w, d, i);
      this.debris.add({
        position: { x: pose.x + f * w * 0.8, y: pose.y + ((i % 3) - 1) * d * 0.25 },
        halfExtents: size,
        shape: look.shape,
        velocity: {
          x: hit.direction.x * speed - hit.direction.y * side,
          y: hit.direction.y * speed + hit.direction.x * side,
        },
        spin: (i % 2 ? 1 : -1) * (5 + i),
        massKg: Math.max(0.2, prop.kind.massKg / count),
        colour,
        heightM: lift + Math.min(1.2, h * (0.4 + (i % 3) * 0.25)),
        verticalSpeedMps: 1.2 + (i % 4) * 0.5,
      });
    }
  }

  private shatter(prop: ArenaProp, hit: PropHit): void {
    const pose = prop.pose;
    const lift = prop.placement.elevationM ?? 0;
    // Where the items on it are now (they ride along with it until it breaks).
    const riders = this.props
      .filter((item) => item.parent === prop && !item.broken && item.looseFall === null && !item.held && !item.body)
      .map((item) => ({ item, at: item.pose }));
    prop.broken = true;
    if (prop.body) this.physics.removeBody(prop.body);
    prop.body = null;
    prop.awake = false;

    this.scatter(prop, hit, prop.kind.material, 1, pose); // the pose from before its body went: it breaks where it came down

    // Whatever was on it drops to the floor and scatters a little.
    for (const { item, at } of riders) {
      const iw = item.size;
      item.body = this.physics.addDebris({
        position: { x: at.x, y: at.y },
        halfExtents: { x: Math.max(0.04, iw.w / 2), y: Math.max(0.04, iw.d / 2) },
        velocity: { x: hit.direction.x * 1.5 + ((item.index % 3) - 1) * 0.6, y: hit.direction.y * 1.5 + 0.3 },
        spin: (item.index % 2 ? 1 : -1) * 4,
        massKg: Math.max(0.1, item.kind.massKg),
      });
      item.looseFall = { heightM: item.placement.elevationM ?? 0, vz: 1.2 };
    }
  }
}
