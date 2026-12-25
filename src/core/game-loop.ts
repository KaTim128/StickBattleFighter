import { FixedStepAccumulator, type FixedStepOptions } from './fixed-step';

export interface GameLoopCallbacks {
  /** Advance the simulation by exactly one fixed step. */
  update(stepS: number): void;
  /** Draw a frame; `alpha` is the interpolation factor between the last two steps. */
  render(alpha: number): void;
  /** Real time the simulation did not get because a frame was too long to be stepped in full. Only for things that must keep to the clock. */
  lostTime?(droppedS: number): void;
}

/** Scheduler seam so the loop can be driven by tests instead of the browser. */
export interface FrameScheduler {
  request(callback: (timeMs: number) => void): number;
  cancel(handle: number): void;
}

/** A display frame this close to its due time is drawn: refresh timestamps wobble by a millisecond or two. */
const RENDER_JITTER_MS = 2;

export const browserScheduler: FrameScheduler = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
};

/** Drives fixed simulation steps and variable-rate rendering (TD-013). */
export class GameLoop {
  private readonly accumulator: FixedStepAccumulator;
  private handle: number | null = null;
  private lastTimeMs: number | null = null;
  /**
   * Game-time speed: 1 = real time, 0.25 = slow motion, 0 = frozen (rendering
   * continues). For reviewing animations (`?slowmo=`) and exact test screenshots.
   */
  timeScale = 1;
  /**
   * The most frames drawn per second (the simulation is not affected). A phone refreshing at 90 or 120 Hz would otherwise draw the arena that often and
   * run hot (TD-370).
   */
  maxRenderHz = Number.POSITIVE_INFINITY;
  private nextRenderMs: number | null = null;
  private lastRenderMs = 0;

  constructor(
    private readonly callbacks: GameLoopCallbacks,
    options?: FixedStepOptions,
    private readonly scheduler: FrameScheduler = browserScheduler,
  ) {
    this.accumulator = new FixedStepAccumulator(options);
  }

  get running(): boolean {
    return this.handle !== null;
  }

  start(): void {
    if (this.running) return;
    this.lastTimeMs = null;
    this.nextRenderMs = null;
    this.accumulator.reset();
    this.handle = this.scheduler.request(this.frame);
  }

  stop(): void {
    if (this.handle !== null) this.scheduler.cancel(this.handle);
    this.handle = null;
  }

  /** Whether this display frame is to be drawn, keeping the average at `maxRenderHz` on any refresh rate (90 Hz draws 60, not 45). */
  private renderDue(timeMs: number): boolean {
    const intervalMs = 1000 / this.maxRenderHz;
    // Never later than one interval after the last, so a pace that is raised (a menu closing) counts at once.
    const due = this.nextRenderMs === null ? timeMs : Math.min(this.nextRenderMs, this.lastRenderMs + intervalMs);
    if (timeMs < due - RENDER_JITTER_MS) return false;
    this.lastRenderMs = timeMs;
    this.nextRenderMs = Math.max(due + intervalMs, timeMs);
    return true;
  }

  private readonly frame = (timeMs: number): void => {
    const elapsedS = this.lastTimeMs === null ? 0 : ((timeMs - this.lastTimeMs) / 1000) * this.timeScale;
    this.lastTimeMs = timeMs;

    const { steps, alpha, droppedS } = this.accumulator.advance(elapsedS);
    for (let i = 0; i < steps; i++) this.callbacks.update(this.accumulator.stepS);
    if (droppedS > 0) this.callbacks.lostTime?.(droppedS);
    if (this.renderDue(timeMs)) this.callbacks.render(alpha);

    if (this.handle !== null) this.handle = this.scheduler.request(this.frame);
  };
}
