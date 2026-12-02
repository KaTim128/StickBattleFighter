/**
 * Is this a phone, a tablet or another small, modest device (owner, 02/12/2026: fighter select must not lag on tablets and mobiles)? Such a device gets the
 * lighter select-screen strips (fewer, smaller frames, drawn one fighter at a time as each is shown). `?lite=1` or `?lite=0` forces either way for testing.
 */
export interface TierSignals {
  readonly coarsePointer: boolean;
  /** Shorter side of the screen, CSS pixels. */
  readonly shortSidePx: number;
  readonly cores?: number;
  readonly memoryGb?: number;
  readonly forced?: boolean;
}

export function isLiteTier(s: TierSignals): boolean {
  if (s.forced !== undefined) return s.forced;
  return (
    s.coarsePointer ||
    s.shortSidePx <= 820 ||
    (s.cores !== undefined && s.cores <= 4) ||
    (s.memoryGb !== undefined && s.memoryGb <= 4)
  );
}

/** The signals of this browser. */
export function readTierSignals(params: URLSearchParams): TierSignals {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const lite = params.get('lite');
  return {
    coarsePointer: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
    shortSidePx: Math.min(screen.width, screen.height),
    cores: nav.hardwareConcurrency,
    memoryGb: nav.deviceMemory,
    ...(lite === '1' ? { forced: true } : lite === '0' ? { forced: false } : {}),
  };
}

/** Select-screen strip size by tier: frames in one breath and the height of each frame in pixels. */
export const STRIP_FULL = { frames: 30, cellH: 440 } as const;
export const STRIP_LITE = { frames: 16, cellH: 320 } as const;
