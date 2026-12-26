import type { ArenaProps } from '../../environment/arena-props';
import {
  CLIMBING,
  type ClimbSurface,
  distanceTo,
  type LandingKind,
  landingKind,
  supportUnder,
} from '../../physics/climbing';
import { forecastLanding, type JumpForecast } from '../../physics/jump-forecast';
import { ledgeVaultTop } from '../../physics/parkour-movement';
import type { PhysicsWorld } from '../../physics/physics-world';
import type { FighterEntity } from './fighter-entity';

/** A solid piece of furniture or scenery: `standable` when its top can be walked on. */
interface SolidPiece extends ClimbSurface {
  readonly standable: boolean;
}

/** The point just outside the piece's nearest side, `clearM` from it. */
function nearestEdge(s: ClimbSurface, x: number, y: number, clearM: number): { x: number; y: number } {
  const left = x - s.x0;
  const right = s.x1 - x;
  const up = y - s.y0;
  const down = s.y1 - y;
  const m = Math.min(left, right, up, down);
  if (m === left) return { x: s.x0 - clearM, y };
  if (m === right) return { x: s.x1 + clearM, y };
  if (m === up) return { x, y: s.y0 - clearM };
  return { x, y: s.y1 + clearM };
}

/**
 * Standing on furniture and landings (jumping onto furniture only: no ledge grabs or climbing since 02/12/2026) in the fight scene (owner, 12/11/2026; no fall damage since 20/11/2026). The
 * rules live in `src/physics/climbing.ts`; this keeps them in step with the props and bodies.
 */
export class SceneClimbing {
  /** Climbable tops this step (reused, rebuilt each step from the standing props). */
  private readonly tops: ClimbSurface[] = [];
  /** Every standing solid prop's footprint and height (what a fighter above furniture can bump into). */
  private readonly solids: SolidPiece[] = [];

  constructor(
    private readonly props: ArenaProps | null,
    private readonly physics: PhysicsWorld,
    private readonly hooks: {
      /** Every landing after a fall or jump, by the real drop (an animation only: falling never hurts). */
      onLand(f: FighterEntity, landing: { dropM: number; kind: LandingKind }): void;
    },
  ) {}

  /** Refresh the furniture (props move, break and get carried). Call once per step. */
  refresh(): void {
    this.tops.length = 0;
    this.solids.length = 0;
    for (const p of this.props?.props ?? []) {
      if (!p.body || p.broken || p.phased || p.held || !p.kind.solid) continue;
      const r = p.rect;
      // A piece lying on its side is only as tall as its shortest side, and offers no top to climb.
      const topM = p.toppled ? Math.min(p.size.w, p.size.d, p.size.h) : p.size.h;
      const standable = p.kind.climbable === true && !p.toppled;
      const s = { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, topM, standable };
      this.solids.push(s);
      if (standable) this.tops.push(s);
    }
  }

  /** The height of the tallest standing piece within `radiusM` of a spot, 0 when there is none. */
  heightAt(x: number, y: number, radiusM: number): number {
    let top = 0;
    for (const s of this.solids) if (s.topM > top && distanceTo(s, x, y) <= radiusM) top = s.topM;
    return top;
  }

  get surfaces(): readonly ClimbSurface[] {
    return this.tops;
  }

  /**
   * What this fighter stands on (or would land on): the highest top under it not above its feet;
   * walking on furniture, also a neighbouring top across a small gap or step (owner, 13/11/2026).
   */
  floorFor(f: FighterEntity): number {
    return supportUnder(this.tops, f.x, f.y, f.hop.heightM, f.hop.floorM ?? 0, !f.airborne);
  }

  /** Parkour: the top this airborne fighter's feet are just short of at a platform's edge (see `ledgeVaultTop`), or null. */
  vaultTop(f: FighterEntity): number | null {
    if (!f.airborne || !f.body) return null;
    return ledgeVaultTop(
      this.tops,
      { x: f.x, y: f.y, heightM: f.hop.heightM },
      f.body.linvel(),
      f.def.body.footRadiusM,
    );
  }

  /** Where this airborne fighter lands if it keeps its present speed (null on the ground, or when nothing is found). */
  forecast(f: FighterEntity): JumpForecast | null {
    if (!f.airborne || !f.body) return null;
    const v = f.body.linvel();
    return forecastLanding(
      { x: f.x, y: f.y, heightM: f.hop.heightM, verticalSpeedMps: f.hop.verticalSpeedMps },
      v,
      f.def.movement.hopGravityMps2,
      (x, y, h) => supportUnder(this.tops, x, y, h, 0, false),
    );
  }

  /**
   * Would a hop carry this fighter over what it is walking into? True when a piece of furniture stands just ahead along `move` and its top is
   * within what the fighter's own jump can clear; a taller piece is left to the route round it. AI fighters and minions use it so they never stand
   * pushing at a crate they could simply hop over.
   */
  hurdleAhead(f: FighterEntity, move: { x: number; y: number }): boolean {
    const len = Math.hypot(move.x, move.y);
    if (len < 0.2 || f.airborne || !f.body) return false;
    const mv = f.def.movement;
    const reachM = (mv.jumpSpeedMps ** 2 / (2 * mv.hopGravityMps2)) * 0.9;
    const floorM = f.hop.floorM ?? 0;
    const v = f.body.linvel();
    const r = f.def.body.footRadiusM;
    const ahead = r + 0.3 + Math.hypot(v.x, v.y) * 0.12;
    const px = f.x + (move.x / len) * ahead;
    const py = f.y + (move.y / len) * ahead;
    for (const s of this.solids) {
      if (s.topM <= floorM + CLIMBING.stepHeightM * 0.5 || s.topM > floorM + reachM) continue;
      if (distanceTo(s, px, py) < r * 0.9) return true;
    }
    return false;
  }

  /** Is everything standing on the straight way to `to` low enough for this fighter to hop over or onto? */
  hopWay(f: FighterEntity, to: { x: number; y: number }): boolean {
    const mv = f.def.movement;
    const topM = (f.hop.floorM ?? 0) + (mv.jumpSpeedMps ** 2 / (2 * mv.hopGravityMps2)) * 0.9;
    const r = f.def.body.footRadiusM * 0.9;
    const d = Math.hypot(to.x - f.x, to.y - f.y);
    const n = Math.max(1, Math.ceil(d / 0.3));
    return this.solids.every((s) => {
      if (s.standable && s.topM <= topM) return true;
      for (let i = 0; i <= n; i++)
        if (distanceTo(s, f.x + ((to.x - f.x) * i) / n, f.y + ((to.y - f.y) * i) / n) < r) return false;
      return true;
    });
  }

  /** Before the physics step: above furniture height the body passes over furniture (the scene blocks taller pieces itself). */
  beforePhysics(f: FighterEntity, throughFighters: boolean): void {
    if (!f.body) return;
    const over = f.hop.heightM > CLIMBING.overFurnitureM;
    if (over !== f.overFurniture || throughFighters !== f.throughFighters) {
      this.physics.setOverFurniture(f.body, over, throughFighters);
      f.throughFighters = throughFighters;
      f.overFurniture = over;
    }
  }

  /** After the physics step: a fighter above furniture cannot move into a piece taller than its feet. */
  afterPhysics(f: FighterEntity): void {
    if (!f.overFurniture || !f.body) return;
    const r = f.def.body.footRadiusM;
    // Walking on furniture, a neighbour up to a step higher is walked onto, not bumped into.
    const step = !f.airborne && (f.hop.floorM ?? 0) > 0 ? CLIMBING.stepHeightM : 0.02;
    for (const s of this.solids) {
      if (s.topM <= f.hop.heightM + step) continue;
      const dNow = distanceTo(s, f.curr.x, f.curr.y);
      if (dNow <= 0 && !s.standable) {
        // Dropping onto the top of a piece nobody can stand on (a trailer, a truck): slid off its nearest side, never down inside it.
        const out = nearestEdge(s, f.curr.x, f.curr.y, r + 0.05);
        f.body.setTranslation(out, true);
        f.curr.x = out.x;
        f.curr.y = out.y;
        return;
      }
      const dBefore = distanceTo(s, f.prev.x, f.prev.y);
      // Blocked on entering, and also when already touching the side (a jump taken against a wall) and pressing deeper: the body is only let out or along.
      if (dNow >= r || dNow >= dBefore - 1e-4) continue;
      // Blocked by its side: stay where it was this step.
      f.body.setTranslation({ x: f.prev.x, y: f.prev.y }, true);
      Object.assign(f.curr, f.prev);
      return;
    }
  }

  /** After the hop step: track the fall and play the landing (no damage). */
  land(f: FighterEntity, wasAirborne: boolean): void {
    if (f.airborne) {
      f.fallPeakM = Math.max(f.fallPeakM, f.hop.heightM);
      return;
    }
    if (wasAirborne) {
      // The real drop: from the highest point of this fall to what the feet land on (once per fall).
      const dropM = Math.max(0, f.fallPeakM - (f.hop.floorM ?? 0));
      this.hooks.onLand(f, { dropM, kind: landingKind(dropM) });
    }
    f.fallPeakM = f.hop.heightM;
    f.takeoffM = f.hop.heightM; // where the next jump starts from
  }
}
