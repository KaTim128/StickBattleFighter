/**
 * Impact feedback for the camera (REQ-CAM-4, PRS-3/8). "Trauma" (0..1) is added
 * by hits and fades steadily; shake strength grows with trauma², so light hits
 * barely move the view and big ones feel big. Movement uses smooth layered
 * waves, not random jumps, so it never looks jittery. A zoom "punch" briefly
 * pushes in and eases back out.
 */
export interface ShakeState {
  /** World-space offset of the view, metres. */
  offsetX: number;
  offsetY: number;
  /** Zoom multiplier (1 = none). */
  zoom: number;
}

export interface ShakeTuning {
  /** Largest offset at full trauma, metres. */
  readonly maxOffsetM: number;
  /** Trauma lost per second. */
  readonly decayPerS: number;
  /** How quickly the zoom punch settles (higher = faster). */
  readonly punchSettleRate: number;
}

export const DEFAULT_SHAKE: ShakeTuning = { maxOffsetM: 0.45, decayPerS: 1.6, punchSettleRate: 9 };

const wave = (t: number, seed: number): number =>
  (Math.sin(t * 37.1 + seed) * 0.6 + Math.sin(t * 61.7 + seed * 2.3) * 0.3 + Math.sin(t * 97.3 + seed * 5.1) * 0.1) /
  1.0;

/**
 * A crowded fight (2 vs 2, 4 vs 4; owner, 22/12/2026: less shaking): only a major impact (`minTrauma` or more) moves the view, softened by `scale`,
 * never above `cap`, and blows landing together do not add up. Only a big zoom punch (`minPunch`) pushes in.
 */
export const CALM_SHAKE = { minTrauma: 0.45, scale: 0.65, cap: 0.55, minPunch: 0.08 } as const;

export class CameraShake {
  /** Set for a crowded fight: see `CALM_SHAKE`. */
  calm = false;
  private traumaLevel = 0;
  private punchLevel = 0;
  private timeS = 0;

  constructor(private readonly tuning: ShakeTuning = DEFAULT_SHAKE) {}

  get trauma(): number {
    return this.traumaLevel;
  }

  /** Add trauma from an impact (e.g. 0.2 light hit, 0.6 heavy hit, 1 ultimate). Capped at 1. */
  addTrauma(amount: number): void {
    if (!this.calm) this.traumaLevel = Math.min(1, this.traumaLevel + Math.max(0, amount));
    else if (amount >= CALM_SHAKE.minTrauma)
      this.traumaLevel = Math.max(this.traumaLevel, Math.min(CALM_SHAKE.cap, amount * CALM_SHAKE.scale));
  }

  /** Brief zoom-in, as a fraction (0.05 = 5% closer). Stronger punches replace weaker ones. */
  punch(amount: number): void {
    if (this.calm && amount < CALM_SHAKE.minPunch) return;
    this.punchLevel = Math.max(this.punchLevel, Math.max(0, amount));
  }

  update(dtS: number): ShakeState {
    this.timeS += dtS;
    this.traumaLevel = Math.max(0, this.traumaLevel - this.tuning.decayPerS * dtS);
    this.punchLevel *= Math.exp(-this.tuning.punchSettleRate * dtS);
    if (this.punchLevel < 1e-4) this.punchLevel = 0;
    const strength = this.tuning.maxOffsetM * this.traumaLevel * this.traumaLevel;
    if (strength === 0) return { offsetX: 0, offsetY: 0, zoom: 1 + this.punchLevel };
    return {
      offsetX: strength * wave(this.timeS, 1.3),
      offsetY: strength * wave(this.timeS, 4.7),
      zoom: 1 + this.punchLevel,
    };
  }
}
