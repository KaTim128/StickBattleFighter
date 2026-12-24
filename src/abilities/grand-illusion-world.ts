import type { AbilityDef, GrandIllusionDelivery } from './ability-def';
import type { AbilityHost } from './ability-world';
import {
  endAtS,
  figureAt,
  finishAtS,
  type GrandState,
  hitAtS,
  isDispelled,
  lungeAtS,
  revealAtS,
  standingFigures,
  vanishStartS,
} from './grand-illusion';

/**
 * Grand Illusions under way (the rules of where every figure is are in `grand-illusion.ts`). The real caster is sheltered (unseen and untouchable) from
 * the start of the sequence until he steps out, and held still from start to end. Online the server runs this; a client only draws what it is told.
 */
export interface GrandIllusion extends GrandState {
  readonly casterId: string;
  readonly targetId: string;
  readonly def: AbilityDef;
  readonly d: GrandIllusionDelivery;
  /** Blows aimed and blows resolved so far. */
  aimed: number;
  struck: number;
  revealed: boolean;
  finished: boolean;
}

/** The centre closes on a moving opponent this fast (a share per second): far enough behind that walking clear works. */
const FOLLOW_PER_S = 3;
/** He steps out this far from the opponent, metres. */
const REAL_GAP_M = 1.25;

export class GrandIllusionWorld {
  list: GrandIllusion[] = [];
  /** An online screen: nothing is struck or moved here, the server's list replaces this one. */
  remote = false;

  constructor(private readonly rng: () => number) {}

  of(casterId: string): GrandIllusion | null {
    return this.list.find((g) => g.casterId === casterId) ?? null;
  }

  runningIds(casterId: string): string[] {
    return this.list.filter((g) => g.casterId === casterId).map((g) => g.def.id);
  }

  /** Begin round the nearest enemy in range; false when there is none. An online screen leaves it to the server. */
  start(casterId: string, def: AbilityDef, d: GrandIllusionDelivery, host: AbilityHost): boolean {
    if (this.remote) return true;
    const all = host.fighters();
    const caster = all.find((f) => f.id === casterId);
    if (!caster) return false;
    let target: (typeof all)[number] | null = null;
    let best = d.rangeM;
    for (const f of all) {
      if (!this.enemy(caster, f) || !f.hittable) continue;
      const gap = Math.hypot(f.x - caster.x, f.y - caster.y);
      if (gap <= best) {
        best = gap;
        target = f;
      }
    }
    if (!target) return false;
    this.drop(casterId, host);
    this.list.push({
      casterId,
      targetId: target.id,
      def,
      d,
      x: target.x,
      y: target.y,
      aimX: target.x,
      aimY: target.y,
      t: 0,
      base: this.rng() * Math.PI * 2,
      dispelled: 0,
      realX: caster.x,
      realY: caster.y,
      aimed: 0,
      struck: 0,
      revealed: false,
      finished: false,
    });
    host.shelter?.(casterId, true);
    return true;
  }

  update(dtS: number, host: AbilityHost): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const g = this.list[i]!;
      g.t += dtS;
      if (this.remote) continue;
      if (!this.step(g, dtS, host)) this.drop(g.casterId, host);
    }
  }

  /** Is the figure at this place in the sequence still there to be struck by `attackerId`? Dispels the first one `touches` accepts. */
  dispel(attackerId: string, touches: (x: number, y: number) => boolean, host: AbilityHost): boolean {
    if (this.remote) return false;
    const all = host.fighters();
    const attacker = all.find((f) => f.id === attackerId);
    if (!attacker) return false;
    for (const g of this.list) {
      const caster = all.find((f) => f.id === g.casterId);
      if (!caster || !this.enemy(caster, attacker)) continue;
      for (const f of standingFigures(g, g.d)) {
        if (!touches(f.x, f.y)) continue;
        g.dispelled |= 1 << f.i;
        host.emit(this.smoke(g, f.x, f.y));
        return true;
      }
    }
    return false;
  }

  /** The caster was stopped (knocked down, KO'd, seized): the illusion goes and he is himself again. */
  cancel(casterId: string, host: AbilityHost): void {
    this.drop(casterId, host);
  }

  private enemy(caster: { id: string; team?: unknown }, other: { id: string; team?: unknown }): boolean {
    return other.id !== caster.id && (caster.team === undefined || other.team !== caster.team);
  }

  private drop(casterId: string, host: AbilityHost): void {
    const i = this.list.findIndex((g) => g.casterId === casterId);
    if (i < 0) return;
    this.list.splice(i, 1);
    if (this.remote) return;
    host.shelter?.(casterId, false);
    host.drive(casterId, null, 0);
  }

  private smoke(g: GrandIllusion, x: number, y: number) {
    return {
      kind: 'impact' as const,
      ability: g.def.id,
      look: g.def.look,
      vfx: g.def.vfx,
      sfx: 'magic-poof',
      x,
      y,
      radiusM: 0.9,
    };
  }

  /** One step of one illusion; false when it is over. */
  private step(g: GrandIllusion, dtS: number, host: AbilityHost): boolean {
    const { d } = g;
    const all = host.fighters();
    const caster = all.find((f) => f.id === g.casterId);
    const target = all.find((f) => f.id === g.targetId);
    if (!caster || !target || (target.hp ?? 1) <= 0) return false;
    host.drive(g.casterId, { x: 0, y: 0 }, 0);

    if (g.t < vanishStartS(d)) {
      const k = Math.min(1, dtS * FOLLOW_PER_S);
      g.x += (target.x - g.x) * k;
      g.y += (target.y - g.y) * k;
    }
    while (g.aimed < d.strikes && g.t >= lungeAtS(d, g.aimed)) {
      g.aimX = target.x;
      g.aimY = target.y;
      g.aimed++;
    }
    while (g.struck < d.strikes && g.t >= hitAtS(d, g.struck)) {
      const i = g.struck++;
      if (isDispelled(g, i)) continue;
      const f = figureAt(g, d, i);
      const dir = { x: f.dx, y: f.dy };
      const at = { x: g.aimX, y: g.aimY };
      for (const other of all) {
        if (!this.enemy(caster, other) || !other.hittable) continue;
        if (Math.hypot(other.x - at.x, other.y - at.y) > d.strikeRadiusM + other.radiusM) continue;
        host.hitFighter(g.casterId, other.id, d.jab, dir, g.def.look?.hitFlash);
      }
      host.emit({ ...this.smoke(g, at.x, at.y), sfx: g.def.sfx.release, radiusM: 0.6 });
    }
    if (!g.revealed && g.t >= revealAtS(d)) {
      g.revealed = true;
      const away = g.base + Math.PI;
      const want = { x: target.x + Math.cos(away) * REAL_GAP_M, y: target.y + Math.sin(away) * REAL_GAP_M };
      host.shelter?.(g.casterId, false);
      const landed = host.teleport?.(g.casterId, want) ?? { x: caster.x, y: caster.y };
      g.realX = landed.x;
      g.realY = landed.y;
      g.aimX = target.x;
      g.aimY = target.y;
      const dir = { x: target.x - landed.x, y: target.y - landed.y };
      const len = Math.hypot(dir.x, dir.y) || 1;
      host.face?.(g.casterId, { x: dir.x / len, y: dir.y / len });
      host.emit({ ...this.smoke(g, landed.x, landed.y), radiusM: 1.4 });
    }
    if (g.revealed && !g.finished && g.t >= finishAtS(d)) {
      g.finished = true;
      const dx = g.aimX - g.realX;
      const dy = g.aimY - g.realY;
      const len = Math.hypot(dx, dy) || 1;
      const dir = { x: dx / len, y: dy / len };
      const tip = { x: caster.x + dir.x * d.finishReachM, y: caster.y + dir.y * d.finishReachM };
      for (const other of all) {
        if (!this.enemy(caster, other) || !other.hittable) continue;
        if (segmentDistance(caster, tip, other) > d.finishRadiusM + other.radiusM) continue;
        host.hitFighter(g.casterId, other.id, g.def.payload, dir, g.def.look?.hitFlash);
      }
      host.emit({ ...this.smoke(g, tip.x, tip.y), sfx: g.def.sfx.impact, radiusM: 2 });
    }
    return g.t < endAtS(d);
  }
}

function segmentDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
  p: { x: number; y: number },
): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2)) : 0;
  return Math.hypot(p.x - a.x - abx * t, p.y - a.y - aby * t);
}
