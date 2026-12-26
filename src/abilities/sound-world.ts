import type { AbilityDef, AbilityPayload, SoundWavesDelivery } from './ability-def';
import type { AbilityHost, AbilityTarget, Vec2 } from './ability-world';

/**
 * Reson's Shatterwave (TD-428): `count` great fronts of sound roll out one after another from where he stands, each widening as it goes. A front hits
 * every opponent it passes once; whoever dodges as it goes by, or stands behind a wall or furniture, is missed. The last one carries `finish`.
 */
export interface SoundWave {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: SoundWavesDelivery;
  /** Which of the fronts this is, from 0. */
  readonly index: number;
  readonly x0: number;
  readonly y0: number;
  readonly dir: Vec2;
  /** How far the front can run along each of `SPOKES` directions across its width before a wall stops it, metres. */
  readonly reach: readonly number[];
  /** Seconds until it leaves; it runs once this is spent. */
  delayS: number;
  frontM: number;
  /** Seconds since it left. */
  ageS: number;
  readonly passed: Set<string>;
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

export const SPOKES = 17;
/** The front leaves this far from his middle, just past his gauntlets. */
const START_M = 0.5;

/** The direction of spoke `i`, turned across the front's width. */
export function spokeDir(w: SoundWave, i: number): Vec2 {
  const a = w.spec.halfRad * ((i / (SPOKES - 1)) * 2 - 1);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return { x: w.dir.x * c - w.dir.y * s, y: w.dir.x * s + w.dir.y * c };
}

export class SoundWorld {
  readonly waves: SoundWave[] = [];

  constructor(
    private readonly friendly: (f: AbilityTarget, casterId: string, host: AbilityHost) => boolean,
    private readonly hit: HitFn,
  ) {}

  /** Is a front still waiting to leave him, from an ability nothing may stop? */
  unstoppable(casterId: string): boolean {
    return this.waves.some((w) => w.casterId === casterId && w.delayS > 0 && w.def.unstoppable === true);
  }

  runningId(casterId: string): string | undefined {
    return this.waves.find((w) => w.casterId === casterId)?.def.id;
  }

  /** He was stopped: the fronts that have not left yet never do (`all`: the ones on their way end too). */
  clearOf(casterId: string, all: boolean): void {
    for (let i = this.waves.length - 1; i >= 0; i--)
      if (this.waves[i]!.casterId === casterId && (all || this.waves[i]!.delayS > 0)) this.waves.splice(i, 1);
  }

  release(casterId: string, def: AbilityDef, d: SoundWavesDelivery, dir: Vec2, host: AbilityHost): void {
    const at = host.position(casterId);
    host.face?.(casterId, dir);
    for (let index = 0; index < d.count; index++) {
      const wave: SoundWave = {
        casterId,
        def,
        spec: d,
        index,
        x0: at.x,
        y0: at.y,
        dir,
        reach: [],
        delayS: index * d.gapS,
        frontM: START_M,
        ageS: 0,
        passed: new Set(),
      };
      const reach = Array.from({ length: SPOKES }, (_, i) => {
        const s = spokeDir(wave, i);
        return d.rangeM * (host.blocked(at, { x: at.x + s.x * d.rangeM, y: at.y + s.y * d.rangeM }, false) ?? 1);
      });
      this.waves.push({ ...wave, reach });
    }
  }

  update(dtS: number, host: AbilityHost): void {
    for (let i = this.waves.length - 1; i >= 0; i--) if (this.step(this.waves[i]!, dtS, host)) this.waves.splice(i, 1);
  }

  private step(w: SoundWave, dtS: number, host: AbilityHost): boolean {
    const d = w.spec;
    if (w.delayS > 0) {
      w.delayS -= dtS;
      if (w.delayS > 0) return false;
    }
    if (w.ageS === 0)
      host.emit({
        kind: 'release',
        ability: w.def.id,
        look: w.def.look,
        vfx: 'sound-front',
        sfx: 'shatterwave-blast',
        x: w.x0 + w.dir.x,
        y: w.y0 + w.dir.y,
        dirX: w.dir.x,
        dirY: w.dir.y,
      });
    w.ageS += dtS;
    const behind = w.frontM;
    w.frontM = Math.min(d.rangeM, w.frontM + d.speedMps * dtS);
    const origin = { x: w.x0, y: w.y0 };
    for (const f of host.fighters()) {
      if (!f.hittable || w.passed.has(f.id) || this.friendly(f, w.casterId, host)) continue;
      const [rx, ry] = [f.x - w.x0, f.y - w.y0];
      const far = Math.hypot(rx, ry);
      if (far - f.radiusM > w.frontM || far + f.radiusM < behind - d.thickM) continue;
      // Its body's own width counts at the edges of the front.
      const off = far < 0.01 ? 0 : Math.acos(Math.max(-1, Math.min(1, (rx * w.dir.x + ry * w.dir.y) / far)));
      const near = far - f.radiusM <= d.nearM;
      if (!near && off > d.halfRad + Math.asin(Math.min(1, f.radiusM / Math.max(far, f.radiusM)))) continue;
      // Furniture shelters only further out: at arm's length the sound goes round it.
      if (host.blocked(origin, { x: f.x, y: f.y }, !near) !== null) continue;
      const out = far < 0.01 ? w.dir : { x: rx / far, y: ry / far };
      const payload = w.index === d.count - 1 ? d.finish : w.def.payload;
      if (this.hit(host, w.casterId, f.id, payload, out, w.def.look?.hitFlash, w.def.id, w.def)) w.passed.add(f.id);
    }
    return w.frontM >= d.rangeM;
  }
}
