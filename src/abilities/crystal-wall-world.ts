import type { AbilityDef, CrystalWallDelivery } from './ability-def';
import type { AbilityHost, Vec2 } from './ability-world';

/**
 * Prismor's Crystal Wall (owner 16/12/2026): a curved wall of solid crystal blocks in an arc round his front. Each block is a real static box in
 * the physics world (the same solids Brock's stone uses), so bodies, shots, rays and melee stop against it through the existing collision systems.
 * Nothing hurts it and nothing moves it: it has no hit points, takes no blows and cannot be pushed, kicked or knocked away. It rises over `riseS`
 * and its blocks are removed on the step its `lifeS` runs out.
 */
export interface CrystalPiece {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** Outward direction of the arc at this block (the block's own frame: depth along it, width across it). */
  readonly angleRad: number;
  readonly halfD: number;
  readonly halfW: number;
  /** Relative height (0.8..1.2): the middle of the arc stands tallest. */
  readonly heightK: number;
}

export interface CrystalWall {
  readonly id: string;
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: CrystalWallDelivery;
  /** Centre of the arc and the way it faces. */
  readonly cx: number;
  readonly cy: number;
  readonly faceRad: number;
  readonly pieces: readonly CrystalPiece[];
  ageS: number;
}

const norm = (v: Vec2): Vec2 => {
  const l = Math.hypot(v.x, v.y);
  return l < 1e-6 ? { x: 1, y: 0 } : { x: v.x / l, y: v.y / l };
};

/** Blocks overlap by this much along the arc, so the outer edge of a curve never opens a gap. */
const OVERLAP = 1.14;
/** Bodies caught in a block as it rises are walked out at this speed (m/s). */
const NUDGE_MPS = 6;

export class CrystalWallWorld {
  readonly walls: CrystalWall[] = [];
  private seq = 0;
  private host: AbilityHost | null = null;

  /** Ability ids of this caster that are still standing (their cooldown waits for the wall to go). */
  runningIds(casterId: string): string[] {
    const ids = new Set<string>();
    for (const w of this.walls) if (w.casterId === casterId) ids.add(w.def.id);
    return [...ids];
  }

  /** Start a wall. One per caster: a new one replaces the old. Returns false if `def` is not a Crystal Wall. */
  release(casterId: string, def: AbilityDef, aim: Vec2, host: AbilityHost): boolean {
    const d = def.delivery;
    if (d.type !== 'crystalWall') return false;
    this.host = host;
    for (let i = this.walls.length - 1; i >= 0; i--) if (this.walls[i]!.casterId === casterId) this.drop(i, host);
    const at = host.position(casterId);
    const dir = norm({ x: aim.x - at.x, y: aim.y - at.y });
    const face = Math.atan2(dir.y, dir.x);
    // The arc's centre sits behind him, so the crystal bows out in front of him and wraps round to either side.
    const cx = at.x - dir.x * d.behindM;
    const cy = at.y - dir.y * d.behindM;
    const id = `crystal-wall-${++this.seq}`;
    const segLen = (d.radiusM * d.spanRad) / d.segments;
    const pieces: CrystalPiece[] = [];
    for (let i = 0; i < d.segments; i++) {
      const k = d.segments === 1 ? 0 : (i / (d.segments - 1)) * 2 - 1; // -1..1 across the arc
      const a = face + (k * d.spanRad) / 2;
      const x = cx + Math.cos(a) * d.radiusM;
      const y = cy + Math.sin(a) * d.radiusM;
      // A block in the arena's own wall is left out. Furniture never leaves a hole (owner, 26/12/2026): the crystal grows through it.
      if (host.standable && !host.standable({ x, y }, false)) continue;
      pieces.push({
        id: `${id}-${i}`,
        x,
        y,
        angleRad: a,
        halfD: d.thicknessM / 2,
        halfW: (segLen * OVERLAP) / 2,
        heightK: 1.18 - 0.38 * Math.abs(k) + 0.06 * Math.sin(i * 2.7),
      });
    }
    const wall: CrystalWall = { id, casterId, def, spec: d, cx, cy, faceRad: face, pieces, ageS: 0 };
    this.walls.push(wall);
    for (const p of pieces)
      host.solid?.(p.id, { x: p.x, y: p.y, halfD: p.halfD, halfW: p.halfW, angleRad: p.angleRad });
    this.walkOut(wall, host);
    host.emit({
      kind: 'impact',
      ability: def.id,
      look: def.look,
      vfx: def.vfx,
      sfx: def.sfx.impact,
      x: cx + Math.cos(face) * d.radiusM,
      y: cy + Math.sin(face) * d.radiusM,
      radiusM: d.radiusM * 0.7,
    });
    return true;
  }

  /**
   * Does a standing wall lie between these two places? Judged on the whole arc, so no blow, blast, body wider than its middle or ability that picks its target
   * out reaches through it (owner, 26/12/2026). Going round either end is still open.
   */
  parts(a: Vec2, b: Vec2): boolean {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const qa = dx * dx + dy * dy;
    if (qa < 1e-9) return false;
    return this.walls.some((w) => {
      const fx = a.x - w.cx;
      const fy = a.y - w.cy;
      const { radiusM: r, spanRad, segments } = w.spec;
      const qb = fx * dx + fy * dy;
      const root = qb * qb - qa * (fx * fx + fy * fy - r * r);
      if (root < 0) return false;
      const halfSpan = spanRad / 2 + spanRad / segments / 2;
      return [-1, 1].some((sign) => {
        const t = (-qb + sign * Math.sqrt(root)) / qa;
        if (t < 0 || t > 1) return false;
        const off = Math.atan2(fy + dy * t, fx + dx * t) - w.faceRad;
        return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= halfSpan;
      });
    });
  }

  /** Age every wall; the one whose time is up loses its blocks on this very step. */
  update(dtS: number, host: AbilityHost): void {
    this.host = host;
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const w = this.walls[i]!;
      w.ageS += dtS;
      if (w.ageS >= w.spec.lifeS) {
        host.emit({
          kind: 'impact',
          ability: w.def.id,
          look: w.def.look,
          vfx: 'crystal-shatter',
          sfx: 'crystal-shatter',
          x: w.cx + Math.cos(w.faceRad) * w.spec.radiusM,
          y: w.cy + Math.sin(w.faceRad) * w.spec.radiusM,
          radiusM: w.spec.radiusM * 0.8,
        });
        this.drop(i, host);
      } else if (w.ageS < w.spec.riseS + 0.15) this.walkOut(w, host);
    }
  }

  /** The caster is gone (a respawn or the end of the battle): what he made goes with him. */
  clearOf(casterId: string): void {
    for (let i = this.walls.length - 1; i >= 0; i--)
      if (this.walls[i]!.casterId === casterId) {
        if (this.host) this.drop(i, this.host);
        else this.walls.splice(i, 1);
      }
  }

  private drop(i: number, host: AbilityHost): void {
    const w = this.walls[i]!;
    for (const p of w.pieces) host.solid?.(p.id, null);
    this.walls.splice(i, 1);
  }

  /** Bodies caught inside a block as it rises are walked out the nearest way (they are never crushed or trapped in it). */
  private walkOut(w: CrystalWall, host: AbilityHost): void {
    for (const f of host.fighters()) {
      if (!f.hittable) continue;
      for (const p of w.pieces) {
        const ux = Math.cos(p.angleRad);
        const uy = Math.sin(p.angleRad);
        const rx = f.x - p.x;
        const ry = f.y - p.y;
        const along = rx * ux + ry * uy;
        const across = -rx * uy + ry * ux;
        const out = Math.hypot(Math.max(Math.abs(along) - p.halfD, 0), Math.max(Math.abs(across) - p.halfW, 0));
        if (out >= f.radiusM) continue;
        const sign = along >= 0 ? 1 : -1;
        host.nudge?.(f.id, { x: ux * sign * NUDGE_MPS, y: uy * sign * NUDGE_MPS });
        break;
      }
    }
  }
}
