/**
 * Fight snapshots and the client-side smoothing that keeps online play from feeling laggy (TD-188). Pure and unit-tested; no DOM, no game engine.
 *  - The server sends ONE small snapshot per tick (20 Hz) with both fighters.
 *  - The opponent is drawn `INTERP_DELAY_S` in the past, interpolated between two snapshots, so network jitter never shows as stutter.
 *  - Your own fighter is predicted locally the same frame you press a key; `easeToward` only nudges it to the server's position, never snaps (unless a
 *    knock, teleport or lag spike put it far away).
 */
export interface FighterSnap {
  /** Position on the floor, metres (3 decimals). */
  readonly x: number;
  readonly y: number;
  /** Height above the floor, metres. */
  readonly h: number;
  readonly facing: 1 | -1;
  readonly hp: number;
  readonly stamina: number;
  /** Combat state name (idle, guarding, stunned, knockdown...), for drawing the right pose. */
  readonly state: string;
}

export interface FightSnapshot {
  /** The server tick this was taken on. */
  readonly tick: number;
  /** Simulation seconds since the fight began. */
  readonly timeS: number;
  /** Seat order: index 0 is p1, 1 is p2. */
  readonly fighters: readonly [FighterSnap, FighterSnap];
  /** The last input number the server applied for each seat (the client drops its older pending inputs). */
  readonly acked: readonly [number, number];
}

const round = (v: number, places: number): number => {
  const m = 10 ** places;
  return Math.round(v * m) / m;
};

export function roundSnap(f: FighterSnap): FighterSnap {
  return {
    ...f,
    x: round(f.x, 3),
    y: round(f.y, 3),
    h: round(f.h, 3),
    hp: round(f.hp, 1),
    stamina: round(f.stamina, 1),
  };
}

/** Seconds the opponent is drawn behind the newest snapshot: two ticks at 20 Hz, enough to ride out one late packet. */
export const INTERP_DELAY_S = 0.1;
/** Snapshots older than this are dropped; the buffer never grows. */
const KEEP = 12;
/** If the newest snapshot is older than this the opponent is held where it is (a stalled link never stretches a pose). */
const MAX_EXTRAPOLATE_S = 0.25;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** The interpolation buffer for one opponent. */
export class SnapshotBuffer {
  private readonly items: FightSnapshot[] = [];

  push(s: FightSnapshot): void {
    const last = this.items[this.items.length - 1];
    if (last && s.tick <= last.tick) return; // late or duplicate: ignored
    this.items.push(s);
    if (this.items.length > KEEP) this.items.shift();
  }

  get latest(): FightSnapshot | null {
    return this.items[this.items.length - 1] ?? null;
  }

  /**
   * The fighter at server time `serverTimeS - INTERP_DELAY_S`, blended between the two snapshots around that moment. Before the first snapshot it is
   * null; after the newest it holds the newest (for at most `MAX_EXTRAPOLATE_S`, then still holds: a pose is never invented).
   */
  sample(seat: 0 | 1, serverTimeS: number): FighterSnap | null {
    if (this.items.length === 0) return null;
    const t = serverTimeS - INTERP_DELAY_S;
    const first = this.items[0]!;
    if (t <= first.timeS) return first.fighters[seat];
    for (let i = this.items.length - 1; i > 0; i--) {
      const b = this.items[i]!;
      const a = this.items[i - 1]!;
      if (t >= a.timeS) {
        if (t >= b.timeS) return b.fighters[seat];
        const k = (t - a.timeS) / Math.max(1e-6, b.timeS - a.timeS);
        const fa = a.fighters[seat];
        const fb = b.fighters[seat];
        return {
          x: lerp(fa.x, fb.x, k),
          y: lerp(fa.y, fb.y, k),
          h: lerp(fa.h, fb.h, k),
          facing: k < 0.5 ? fa.facing : fb.facing,
          hp: fb.hp,
          stamina: fb.stamina,
          state: fb.state,
        };
      }
    }
    return this.items[this.items.length - 1]!.fighters[seat];
  }

  /** The server time estimate to draw at: the newest snapshot's time plus how long ago it arrived (never beyond the extrapolation limit). */
  serverTimeAt(nowS: number, arrivedAtS: number): number {
    const last = this.latest;
    return last ? last.timeS + Math.min(MAX_EXTRAPOLATE_S, Math.max(0, nowS - arrivedAtS)) : 0;
  }
}

/** A prediction error larger than this is a real displacement (knockback, teleport, a long stall): follow it at once. */
export const SNAP_DISTANCE_M = 2.5;
/** How fast the local fighter eases toward the server's (per second); about 90 % of an error is gone in 0.25 s. */
const EASE_RATE = 9;
/**
 * The server's copy of you is always one network trip behind where you are (you predict, it confirms), so a gap this small is NOT an error and is left alone:
 * pulling you back to it would feel like rubber. Only the part of a gap beyond this is eased away.
 */
export const LAG_DEADZONE_M = 0.7;

/**
 * Where to draw your own fighter: the locally predicted position, nudged toward the server's. Small gaps are ignored, larger ones are removed smoothly (never a
 * jolt); a big one (knockback, teleport) is taken at once.
 */
export function easeToward(
  predicted: { readonly x: number; readonly y: number },
  server: { readonly x: number; readonly y: number },
  dtS: number,
  deadzoneM = 0,
): { x: number; y: number } {
  const dx = server.x - predicted.x;
  const dy = server.y - predicted.y;
  const dist = Math.hypot(dx, dy);
  if (dist > SNAP_DISTANCE_M) return { x: server.x, y: server.y };
  if (dist <= deadzoneM) return { x: predicted.x, y: predicted.y };
  const k = (1 - Math.exp(-EASE_RATE * Math.max(0, dtS))) * ((dist - deadzoneM) / dist);
  return { x: predicted.x + dx * k, y: predicted.y + dy * k };
}
