/** How sharp the picture is drawn, as shares of what the settings ask for. */
const STEPS = [1, 0.85, 0.72, 0.6] as const;
/** Frames are judged this many seconds at a time. */
const WINDOW_S = 2;
/** Slower than this on average (50 a second) is a struggle; faster than this (57) is easy. */
const SLOW_S = 1 / 50;
const EASY_S = 1 / 57;
/** A longer gap is a pause or a load, not drawing. */
const STALL_S = 0.25;
/** A step down must win at least this share of the frame time, or pixels were not what was slow. */
const WORTH = 0.06;
/** How long it must stay easy before a sharper picture is tried again; doubled each time that turns out to be too much. */
const RETRY_S = 30;

/**
 * Keeps a phone from running hot (owner, 25/12/2026, TD-423). A chip that is too warm slows itself down, and drawing the same picture on it only makes it
 * warmer. When frames run long for a while the picture is drawn a little less sharp, and sharp again once there is room to spare. It counts frame times only,
 * so it never touches the fight.
 */
export class SharpnessGovernor {
  private step = 0;
  private time = 0;
  private frames = 0;
  private slowWindows = 0;
  private easyS = 0;
  private retryS = RETRY_S;
  /** The frame time before the last step down, until it is known whether that helped. */
  private before: number | null = null;
  /** Pixels are not what is slow: leave the picture alone. */
  private useless = false;

  get scale(): number {
    return STEPS[this.step]!;
  }

  /** Count one frame; true when the picture should now be drawn at another `scale`. */
  frame(dtS: number): boolean {
    if (dtS <= 0 || dtS > STALL_S || this.useless) return false;
    this.time += dtS;
    this.frames++;
    if (this.time < WINDOW_S) return false;
    const mean = this.time / this.frames;
    this.time = 0;
    this.frames = 0;
    return this.judge(mean);
  }

  private judge(mean: number): boolean {
    if (this.before !== null) {
      const helped = mean < this.before * (1 - WORTH);
      this.before = null;
      if (!helped && mean > SLOW_S) {
        this.useless = true;
        this.step--;
        return true;
      }
    }
    this.slowWindows = mean > SLOW_S ? this.slowWindows + 1 : 0;
    this.easyS = mean < EASY_S ? this.easyS + WINDOW_S : 0;
    if (this.slowWindows >= 2 && this.step < STEPS.length - 1) {
      this.slowWindows = 0;
      this.before = mean;
      this.step++;
      return true;
    }
    if (this.step > 0 && this.easyS >= this.retryS) {
      this.easyS = 0;
      this.retryS *= 2;
      this.step--;
      return true;
    }
    return false;
  }
}
