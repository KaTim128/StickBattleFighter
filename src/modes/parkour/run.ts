import type { CourseDef } from './course';
import { type PadPose, padPose } from './pad-motion';

/** Seconds added to your time for each fall. */
export const FALL_PENALTY_S = 3;
/** Standing on the floor this long outside every pad counts as a fall (a hop that lands short is a fall at once; this only filters a stray frame). */
export const FALL_AFTER_S = 0.12;
/** Landing further ahead than this many pads past the furthest one reached is a shortcut (and so is landing past a gate that was not stood on). */
export const MAX_SKIP_PADS = 2;
/** How near a pad's top the feet must be to stand on it, metres. */
const TOP_TOLERANCE_M = 0.08;

export type Medal = 'gold' | 'silver' | 'bronze' | 'none';
export type ParkourPhase = 'ready' | 'running' | 'finished';

/** What the run reads of the player each step. */
export interface PlayerSpot {
  readonly x: number;
  readonly y: number;
  /** Height of the feet above the pit floor. */
  readonly heightM: number;
  /** In the air (a jump, a fall or an ability's flight). */
  readonly airborne: boolean;
  /** The player pressed a move or action (starts the clock). */
  readonly acting: boolean;
}

export type ParkourEvent =
  | { kind: 'start' }
  | { kind: 'checkpoint'; pad: number }
  | { kind: 'fall'; respawnPad: number }
  /** A movement ability carried the fighter past a section: back to the last pad stood on. */
  | { kind: 'skip'; respawnPad: number }
  | { kind: 'finish'; timeS: number; medal: Medal };

export function medalFor(course: CourseDef, timeS: number): Medal {
  const [gold, silver, bronze] = course.medalsS;
  return timeS <= gold ? 'gold' : timeS <= silver ? 'silver' : timeS <= bronze ? 'bronze' : 'none';
}

/**
 * One parkour attempt (owner, 09/12/2026), with no drawing and no physics: it reads where the player stands (the shared engine's own position and height) and says what
 * happened: the clock started, a checkpoint saved, a fall (back to the last checkpoint, with a time penalty) or the finish. The scene moves the player; this only judges.
 */
export class ParkourRun {
  phase: ParkourPhase = 'ready';
  /** Time on the clock without penalties. */
  runS = 0;
  falls = 0;
  /** The last checkpoint pad (0 = the start). */
  checkpoint = 0;
  /** The pad last stood on (how far along the route you are). */
  progress = 0;
  medal: Medal = 'none';
  /** The pad last stood on legitimately. */
  lastPad = 0;
  /** Seconds on the course clock (platforms move and blink by it; it runs from the start of the run, started or not). */
  clockS = 0;
  /** Where every pad is now, and where it was a step ago (what the scene moves, and how far a rider is carried). */
  poses: PadPose[];
  prevPoses: PadPose[];
  private readonly visited = new Set<number>([0]);
  private offPadS = 0;
  private finishedAtS = 0;

  constructor(readonly course: CourseDef) {
    this.poses = course.pads.map((p) => padPose(p, 0));
    this.prevPoses = this.poses;
  }

  /** Time shown and ranked: the clock plus every fall's penalty. */
  get timeS(): number {
    return this.phase === 'finished' ? this.finishedAtS : this.runS + this.falls * FALL_PENALTY_S;
  }

  /** The pad whose top the spot stands on, or -1. */
  padAt(p: PlayerSpot): number {
    if (p.airborne) return -1;
    for (let i = 0; i < this.course.pads.length; i++) {
      const pad = this.course.pads[i]!;
      const at = this.poses[i]!;
      if (!at.solid || Math.abs(p.x - at.x) > pad.w / 2 || Math.abs(p.y - at.y) > pad.d / 2) continue;
      if (Math.abs(p.heightM - pad.h) <= TOP_TOLERANCE_M) return i;
    }
    return -1;
  }

  step(dt: number, p: PlayerSpot): ParkourEvent[] {
    const events = this.judge(dt, p);
    this.clockS += dt;
    this.prevPoses = this.poses;
    this.poses = this.course.pads.map((pad) => padPose(pad, this.clockS));
    return events;
  }

  /** Whether the fighter has stood on a pad on this attempt. */
  hasVisited(index: number): boolean {
    return this.visited.has(index);
  }

  /** Whether landing on `on` skips a section the fighter has not been through. */
  private skips(on: number): boolean {
    if (on <= this.progress) return false;
    if (on > this.progress + MAX_SKIP_PADS) return true;
    for (let i = this.progress + 1; i < on; i++) if (this.course.pads[i]!.gate && !this.visited.has(i)) return true;
    return false;
  }

  /** The nearest pad at or before `index` that stays still (a ferry or a blinking pad is no place to be put back on). */
  private stillPadAtOrBefore(index: number): number {
    for (let i = index; i > 0; i--) {
      const pad = this.course.pads[i]!;
      if (!pad.slide && !pad.vanish) return i;
    }
    return 0;
  }

  private judge(dt: number, p: PlayerSpot): ParkourEvent[] {
    if (this.phase === 'finished') return [];
    const events: ParkourEvent[] = [];
    if (this.phase === 'ready') {
      if (!p.acting && !p.airborne) return events;
      this.phase = 'running';
      events.push({ kind: 'start' });
    }
    this.runS += dt;
    const on = this.padAt(p);
    if (on >= 0 && this.skips(on)) {
      this.offPadS = 0;
      events.push({ kind: 'skip', respawnPad: this.stillPadAtOrBefore(this.lastPad) });
      return events;
    }
    if (on >= 0) {
      this.offPadS = 0;
      this.visited.add(on);
      this.lastPad = on;
      this.progress = Math.max(this.progress, on);
      if (on === this.course.pads.length - 1) {
        this.phase = 'finished';
        this.finishedAtS = this.runS + this.falls * FALL_PENALTY_S;
        this.medal = medalFor(this.course, this.finishedAtS);
        events.push({ kind: 'finish', timeS: this.finishedAtS, medal: this.medal });
        return events;
      }
      if (on > this.checkpoint && this.course.checkpoints.includes(on)) {
        this.checkpoint = on;
        events.push({ kind: 'checkpoint', pad: on });
      }
      return events;
    }
    // Not on a pad: standing on the pit floor is a fall; being in the air is fine (a hop, or an ability's flight).
    if (!p.airborne && p.heightM <= TOP_TOLERANCE_M) {
      this.offPadS += dt;
      if (this.offPadS >= FALL_AFTER_S) {
        this.offPadS = 0;
        this.falls++;
        events.push({ kind: 'fall', respawnPad: this.checkpoint });
      }
    } else this.offPadS = 0;
    return events;
  }

  /** Start again from the beginning. */
  reset(): void {
    this.phase = 'ready';
    this.runS = 0;
    this.falls = 0;
    this.checkpoint = 0;
    this.progress = 0;
    this.lastPad = 0;
    this.visited.clear();
    this.visited.add(0);
    this.clockS = 0;
    this.poses = this.course.pads.map((pad) => padPose(pad, 0));
    this.prevPoses = this.poses;
    this.medal = 'none';
    this.offPadS = 0;
    this.finishedAtS = 0;
  }
}
