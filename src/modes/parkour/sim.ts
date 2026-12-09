import type { Course, Rect, Surface } from './course';

/**
 * The parkour rules, with no drawing (plan Phase 8). Fixed-step and deterministic: the same inputs give the same run. Move on the surfaces, jump across gaps, fall into the
 * pit and you restart from the last checkpoint; the clock starts at the first move and stops at the finish.
 */
export const PARKOUR = {
  radiusM: 0.3,
  speedMps: 4.6,
  airControl: 0.85,
  jumpMps: 7,
  gravityMps2: 18,
  /** The most a surface can stand above your feet and still be stepped onto without a jump. */
  stepM: 0.35,
  /** Below this you have fallen (metres): the pit is bottomless for the rules. */
  pitM: -2.5,
  /** Seconds of coyote time: a jump still works this long after running off an edge. */
  coyoteS: 0.1,
} as const;

export interface ParkourInput {
  readonly mx: number;
  readonly my: number;
  readonly jump: boolean;
}

export interface ParkourState {
  x: number;
  y: number;
  z: number;
  vz: number;
  grounded: boolean;
  /** Index of the last checkpoint reached (-1: the start). */
  checkpoint: number;
  timeS: number;
  running: boolean;
  finished: boolean;
  falls: number;
  /** The surface being stood on (it carries you when it moves), or -1. */
  on: number;
}

/** A surface's rectangle at a moment (moving surfaces slide). */
export function surfaceAt(s: Surface, tS: number): Rect {
  if (!s.move) return s;
  const k = Math.sin((2 * Math.PI * tS) / s.move.periodS);
  return { x: s.x + s.move.ax * k, y: s.y + s.move.ay * k, w: s.w, h: s.h };
}

const inside = (r: Rect, x: number, y: number, pad = 0): boolean =>
  x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;

export class ParkourSim {
  readonly state: ParkourState;
  private clockS = 0;
  private coyoteLeftS = 0;

  constructor(readonly course: Course) {
    this.state = {
      x: course.start.x,
      y: course.start.y,
      z: 0,
      vz: 0,
      grounded: true,
      checkpoint: -1,
      timeS: 0,
      running: false,
      finished: false,
      falls: 0,
      on: -1,
    };
  }

  /** Where a fall puts you back: the last checkpoint's centre, or the start. */
  respawnPoint(): { x: number; y: number } {
    const c = this.course.checkpoints[this.state.checkpoint];
    return c ? { x: c.x + c.w / 2, y: c.y + c.h / 2 } : this.course.start;
  }

  /** Seconds since the course loaded (moving surfaces follow it). */
  get clock(): number {
    return this.clockS;
  }

  restart(): void {
    const s = this.state;
    Object.assign(s, {
      x: this.course.start.x,
      y: this.course.start.y,
      z: 0,
      vz: 0,
      grounded: true,
      checkpoint: -1,
      timeS: 0,
      running: false,
      finished: false,
      falls: 0,
      on: -1,
    });
    this.clockS = 0;
  }

  /** The highest surface under (x, y) that is no higher than `z + stepM` (or -Infinity for the pit). */
  private floorAt(x: number, y: number, z: number): { height: number; index: number } {
    let best = { height: Number.NEGATIVE_INFINITY, index: -1 };
    this.course.surfaces.forEach((s, i) => {
      if (inside(surfaceAt(s, this.clockS), x, y) && s.height <= z + PARKOUR.stepM && s.height > best.height)
        best = { height: s.height, index: i };
    });
    return best;
  }

  /** A surface whose side stops you: you are lower than its top by more than a step, and the move would put you inside it. */
  private blocked(x: number, y: number, z: number): boolean {
    return this.course.surfaces.some(
      (s) => s.height > z + PARKOUR.stepM && inside(surfaceAt(s, this.clockS), x, y, PARKOUR.radiusM * 0.6),
    );
  }

  step(dt: number, input: ParkourInput): void {
    const s = this.state;
    if (s.finished) return;
    const wants = input.mx !== 0 || input.my !== 0 || input.jump;
    if (wants) s.running = true;
    if (s.running) s.timeS += dt;

    // Carry the player with a moving surface.
    const before = s.on >= 0 ? surfaceAt(this.course.surfaces[s.on]!, this.clockS) : null;
    this.clockS += dt;
    if (before && s.grounded) {
      const after = surfaceAt(this.course.surfaces[s.on]!, this.clockS);
      s.x += after.x - before.x;
      s.y += after.y - before.y;
    }

    const len = Math.hypot(input.mx, input.my);
    const k = len > 1 ? 1 / len : 1;
    const speed = PARKOUR.speedMps * (s.grounded ? 1 : PARKOUR.airControl);
    const nx = s.x + input.mx * k * speed * dt;
    const ny = s.y + input.my * k * speed * dt;
    if (!this.blocked(nx, s.y, s.z)) s.x = nx;
    if (!this.blocked(s.x, ny, s.z)) s.y = ny;

    // Standing: stay on the floor under you; walking off an edge starts a fall (with a moment of coyote time to still jump).
    const floor = this.floorAt(s.x, s.y, s.z);
    if (s.grounded) {
      if (floor.index < 0 || floor.height < s.z - 1e-6) {
        s.grounded = false;
        s.on = -1;
        this.coyoteLeftS = PARKOUR.coyoteS;
      } else {
        s.z = floor.height;
        s.on = floor.index;
      }
    } else this.coyoteLeftS = Math.max(0, this.coyoteLeftS - dt);

    if (input.jump && (s.grounded || this.coyoteLeftS > 0)) {
      s.vz = PARKOUR.jumpMps;
      s.grounded = false;
      s.on = -1;
      this.coyoteLeftS = 0;
    }

    if (!s.grounded) {
      s.vz -= PARKOUR.gravityMps2 * dt;
      const nz = s.z + s.vz * dt;
      const f = this.floorAt(s.x, s.y, s.z);
      if (s.vz <= 0 && f.index >= 0 && nz <= f.height) {
        s.z = f.height;
        s.vz = 0;
        s.grounded = true;
        s.on = f.index;
      } else s.z = nz;
    }

    if (s.z < PARKOUR.pitM) {
      const p = this.respawnPoint();
      Object.assign(s, { x: p.x, y: p.y, vz: 0, falls: s.falls + 1 });
      const f = this.floorAt(s.x, s.y, 99);
      s.z = f.index >= 0 ? f.height : 0;
      s.grounded = true;
      s.on = f.index;
      return;
    }

    // Checkpoints in order, then the finish.
    const next = this.course.checkpoints[s.checkpoint + 1];
    if (next && s.grounded && inside(next, s.x, s.y)) s.checkpoint += 1;
    if (!next && s.grounded && inside(this.course.finish, s.x, s.y)) s.finished = true;
  }
}

/** A full run is its own personal best only when it is faster than the saved one. */
export function isNewBest(timeS: number, bestS: number | null): boolean {
  return bestS === null || timeS < bestS;
}
