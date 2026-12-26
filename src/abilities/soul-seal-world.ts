import type { AbilityDef, SoulSealDelivery } from './ability-def';
import type { AbilityHost, AbilityTarget, Vec2 } from './ability-world';

/**
 * Soul Tether (Necro, owner 26/12/2026): a death symbol opens under an opponent and charges. Standing inside it for `chargeS` without once leaving
 * links that opponent to Necro for `linkS`: `reflect` of all the health Necro loses is then taken from them too. Leaving early ends it with nothing.
 * `SoulSealView` is the plain part the drawing (and an online client) reads.
 */
export interface SoulSealView {
  readonly casterId: string;
  readonly targetId: string;
  readonly ability: string;
  phase: 'charge' | 'link' | 'fade';
  /** Seconds into the phase, and how long the phase lasts. */
  t: number;
  dur: number;
  /** The symbol on the floor; once linked it rides under the target's feet. */
  x: number;
  y: number;
  readonly radiusM: number;
}

interface SoulSeal extends SoulSealView {
  readonly def: AbilityDef;
  readonly spec: SoulSealDelivery;
  /** Necro's lost health already answered for. */
  seen: number;
}

/** The symbols with their two fighters named another way (seat numbers on the wire, names on a screen). */
export function renameSeals(list: readonly SoulSealView[], rename: (id: string) => string): SoulSealView[] {
  return list.map((s) => ({ ...s, casterId: rename(s.casterId), targetId: rename(s.targetId) }));
}

const FADE_S = 0.5;

export class SoulSealWorld {
  list: SoulSealView[] = [];
  /** An online client draws the server's list and never steps it. */
  remote = false;

  constructor(private readonly friendly: (f: AbilityTarget, casterId: string, host: AbilityHost) => boolean) {}

  view(): SoulSealView[] {
    return this.list.map(({ casterId, targetId, ability, phase, t, dur, x, y, radiusM }) => ({
      casterId,
      targetId,
      ability,
      phase,
      t,
      dur,
      x,
      y,
      radiusM,
    }));
  }

  /** Opens the symbol under `targetId` (or, with nobody in reach, on the floor at `spot`, where it can only fade). */
  open(
    casterId: string,
    def: AbilityDef,
    spec: SoulSealDelivery,
    spot: Vec2,
    targetId: string | null,
    host: AbilityHost,
  ): void {
    this.clearOf(casterId);
    this.list.push({
      casterId,
      targetId: targetId ?? '',
      ability: def.id,
      phase: targetId ? 'charge' : 'fade',
      t: 0,
      dur: targetId ? spec.chargeS : FADE_S,
      x: spot.x,
      y: spot.y,
      radiusM: spec.radiusM,
      def,
      spec,
      seen: 0,
    } as SoulSeal);
    host.emit({
      kind: 'telegraph',
      ability: def.id,
      look: def.look,
      vfx: def.vfx,
      sfx: def.sfx.release,
      x: spot.x,
      y: spot.y,
      radiusM: spec.radiusM,
    });
  }

  clearOf(casterId: string): void {
    for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i]!.casterId === casterId) this.list.splice(i, 1);
  }

  update(dtS: number, host: AbilityHost): void {
    if (this.remote) return;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i] as SoulSeal;
      s.t += dtS;
      if (s.phase === 'fade') {
        if (s.t >= s.dur) this.list.splice(i, 1);
        continue;
      }
      const fighters = host.fighters();
      const target = fighters.find((f) => f.id === s.targetId);
      const caster = fighters.find((f) => f.id === s.casterId);
      const lost = host.damageTaken?.(s.casterId) ?? 0;
      if (s.phase === 'link') {
        // The blow that fells Necro is answered too, then the link is gone.
        const fresh = lost - s.seen;
        s.seen = lost;
        if (fresh > 0 && target?.hittable) host.reflectDamage?.(s.targetId, fresh * s.spec.reflect);
        if (target) {
          s.x = target.x;
          s.y = target.y;
        }
        if (s.t >= s.dur || !target?.hittable || !caster?.hittable) this.fade(s);
        continue;
      }
      // One step outside is enough: the charge never resumes.
      const inside = !!target && Math.hypot(target.x - s.x, target.y - s.y) <= s.radiusM;
      if (!inside || !target.hittable || !caster?.hittable || this.friendly(target, s.casterId, host)) {
        this.fade(s);
        continue;
      }
      if (s.t < s.dur) continue;
      // The binding is an ordinary ability hit, so whatever protects against one (a dodge, invulnerability, a parry) protects against it.
      const bound = host.hitFighter(s.casterId, s.targetId, s.def.payload, { x: 0, y: 1 }, s.def.look?.hitFlash);
      if (!bound || target.dodging) {
        this.fade(s);
        continue;
      }
      s.phase = 'link';
      s.t = 0;
      s.dur = s.spec.linkS;
      s.seen = lost;
      host.emit({
        kind: 'impact',
        ability: s.def.id,
        look: s.def.look,
        vfx: s.def.vfx,
        sfx: s.def.sfx.impact,
        x: target.x,
        y: target.y,
        radiusM: s.radiusM,
      });
    }
  }

  private fade(s: SoulSealView): void {
    s.phase = 'fade';
    s.t = 0;
    s.dur = FADE_S;
  }
}
