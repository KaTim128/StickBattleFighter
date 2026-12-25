import type { GraphicsDetail } from './graphics-quality';

/**
 * Keeps a phone from running hot (owner, 25/12/2026, TD-423 and TD-435). A chip that is too warm slows itself down, and the same work on it only makes it
 * warmer. When frames run long for a while the picture is made cheaper one small measure at a time, and full again once there is room to spare. It only reads
 * the clock, so it never touches the fight: fighters, their moves, every ability's shape and every hit are drawn at every step.
 */
interface Measure {
  /** `pixels` helps the graphics chip, `work` the processor. When one kind turns out not to help, the other is tried. */
  readonly kind: 'pixels' | 'work' | 'pace';
  /** Share of the settings' sharpness. */
  readonly sharpness?: number;
  readonly detail?: Partial<GraphicsDetail>;
  readonly hz?: number;
}
/** In the order they are taken: what is seen least goes first. */
const MEASURES: readonly Measure[] = [
  { kind: 'pixels', sharpness: 0.85 },
  { kind: 'work', detail: { animation: 'low' } },
  { kind: 'pixels', sharpness: 0.72 },
  { kind: 'work', detail: { particles: 'low' } },
  { kind: 'pixels', sharpness: 0.6 },
  // An even 30 looks better than a count that wanders between 25 and 40, and is far less work.
  { kind: 'pace', hz: 30 },
];
/** Frames are judged this many seconds at a time. */
const WINDOW_S = 2;
/** Slower than this on average (50 a second) is a struggle; faster than this (57) is easy. */
const SLOW_S = 1 / 50;
const EASY_S = 1 / 57;
/** The even pace is only for a phone that cannot hold this many a second with everything else taken. */
const PACE_BELOW_S = 1 / 40;
/** A longer gap is a pause or a load, not drawing. */
const STALL_S = 0.25;
/** A measure must win at least this share of the frame time, or it was not what was slow. */
const WORTH = 0.06;
/** How long it must stay easy before a measure is taken back; doubled each time that turns out to be too much. */
const RETRY_S = 30;
/** Working this much of every frame keeps the processor hot although the picture is still smooth; after this many windows in a row it is eased. */
const HOT_BUSY_S = 0.0105;
const HOT_WINDOWS = 5;

export class HeatGovernor {
  /** Measures in force, oldest first. */
  private readonly on: Measure[] = [];
  /** Kinds that did not help. */
  private readonly useless = new Set<Measure['kind']>();
  private time = 0;
  private busy = 0;
  private frames = 0;
  private slowWindows = 0;
  private hotWindows = 0;
  private easyS = 0;
  private retryS = RETRY_S;
  /** The frame time before the last measure, until it is known whether that helped. */
  private before: number | null = null;

  /** Share of the settings' sharpness the picture is drawn at. */
  get scale(): number {
    return this.on.reduce((s, m) => m.sharpness ?? s, 1);
  }
  /** Most frames to draw a second, or null for the usual. */
  get maxHz(): number | null {
    return this.on.find((m) => m.hz)?.hz ?? null;
  }
  /** The player's settings with what is being saved taken off. */
  eased(detail: GraphicsDetail): GraphicsDetail {
    return Object.assign({}, detail, ...this.on.map((m) => m.detail));
  }

  /** Count one frame, `busyS` of which was spent working; true when what is asked of the picture has changed. */
  frame(dtS: number, busyS = 0): boolean {
    if (dtS <= 0 || dtS > STALL_S) return false;
    this.time += dtS;
    this.busy += busyS;
    this.frames++;
    if (this.time < WINDOW_S) return false;
    const mean = this.time / this.frames;
    const busy = this.busy / this.frames;
    this.time = this.busy = this.frames = 0;
    return this.judge(mean, busy);
  }

  private judge(mean: number, busy: number): boolean {
    const slowS = this.maxHz ? 1.12 / this.maxHz : SLOW_S;
    const easyS = this.maxHz ? 1.06 / this.maxHz : EASY_S;
    if (this.before !== null) {
      const last = this.on.at(-1);
      const helped = mean < this.before * (1 - WORTH);
      this.before = null;
      if (last && !helped && mean > slowS) {
        // Not worth what it takes away: put it back and try the other kind.
        this.useless.add(last.kind);
        this.on.pop();
        this.slowWindows = 1;
        return true;
      }
    }
    const slow = mean > slowS;
    this.slowWindows = slow ? this.slowWindows + 1 : 0;
    this.hotWindows = busy > HOT_BUSY_S ? this.hotWindows + 1 : 0;
    this.easyS = mean < easyS && busy <= HOT_BUSY_S ? this.easyS + WINDOW_S : 0;
    if (this.slowWindows >= 2 || this.hotWindows >= HOT_WINDOWS) {
      const next = MEASURES.find(
        (m) =>
          !this.on.includes(m) &&
          !this.useless.has(m.kind) &&
          (m.kind !== 'pace' || mean > PACE_BELOW_S) &&
          (slow || m.kind === 'work'),
      );
      this.slowWindows = this.hotWindows = 0;
      if (!next) return false;
      // The pace is the answer in itself, and a hot but smooth phone shows nothing in its frame time.
      this.before = slow && next.kind !== 'pace' ? mean : null;
      this.on.push(next);
      return true;
    }
    if (this.on.length > 0 && this.easyS >= this.retryS) {
      this.easyS = 0;
      this.retryS *= 2;
      this.on.pop();
      return true;
    }
    return false;
  }
}
