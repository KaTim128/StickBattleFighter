/**
 * Zombie Survival waves, with no drawing and no fighting (owner, 09/12/2026: a wave-based survival mode on the real fight engine). The scene feeds this director
 * how many zombies are alive; it says when a wave starts, which zombies to send and when the wave is cleared. Each wave is bigger, faster to arrive and meaner than
 * the last (more runners, then brutes); clear `FINAL_WAVE` and the player has survived.
 */
export type ZombieKind = 'walker' | 'runner' | 'brute';

/** Waves to clear to win. */
export const FINAL_WAVE = 10;
/** Run length: a number of waves to clear, or `null` for Endless (waves keep growing until the player falls). */
export type RunLength = number | null;

/** Seconds of calm before the first wave and between waves. */
export const FIRST_WAVE_DELAY_S = 4;
export const INTERMISSION_S = 6;

/** The Difficulty setting (Easy .. Expert) scales how many zombies come. */
export const HORDE_SCALE: Readonly<Record<string, number>> = { easy: 0.7, normal: 1, hard: 1.3, expert: 1.6 };

export interface WaveSpec {
  readonly wave: number;
  /** Every zombie of the wave in the order they are sent. */
  readonly queue: readonly ZombieKind[];
  /** Seconds between two arrivals. */
  readonly spawnEveryS: number;
  /** At most this many alive at once (keeps phones smooth); the rest wait their turn. */
  readonly maxAlive: number;
}

/** The counts of a wave: more of everything each time, runners from wave 2, brutes from wave 3. */
/**
 * What each Difficulty adds on top of the bigger waves (owner, 20/12/2026: Hard and Expert were too easy): tougher and harder-hitting zombies, and a smaller breather
 * between waves. Easy and Normal are exactly as before.
 */
export interface HordeTuning {
  /** Multiplier on a zombie's maximum health. */
  readonly hp: number;
  /** Multiplier on a zombie's damage (Power). */
  readonly power: number;
  /** Share of the player's maximum health the second wind restores after a wave. */
  readonly secondWind: number;
  /** How hard the zombies are to stagger (owner, 22/12/2026); absent: as any fighter. */
  readonly control?: {
    /** Share of a stun or flinch's length they suffer. */
    readonly stunTaken: number;
    /** Share of a blow's push they are moved. */
    readonly knockbackTaken: number;
    /** Seconds after a knockdown before another can floor them. */
    readonly knockdownGapS: number;
  };
}

export const HORDE_TUNING: Readonly<Record<string, HordeTuning>> = {
  easy: { hp: 1, power: 1, secondWind: 0.3 },
  normal: { hp: 1, power: 1, secondWind: 0.3 },
  hard: { hp: 1.35, power: 1.2, secondWind: 0.18 },
  expert: {
    hp: 1.8,
    power: 1.45,
    secondWind: 0.08,
    control: { stunTaken: 0.35, knockbackTaken: 0.4, knockdownGapS: 6 },
  },
};

export const DEFAULT_HORDE_TUNING: HordeTuning = HORDE_TUNING.normal!;

export function waveCounts(wave: number, scale = 1): Record<ZombieKind, number> {
  const walkers = Math.round((3 + wave * 1.7) * scale);
  const runners = wave >= 2 ? Math.round((wave - 1) * 1.2 * scale) : 0;
  const brutes = wave >= 3 ? Math.max(1, Math.round(Math.ceil((wave - 2) / 2) * scale)) : 0;
  return { walker: walkers, runner: runners, brute: brutes };
}

/** A wave's queue: walkers and runners mixed, brutes arriving in the second half. `random` is the scene's seeded generator. */
export function waveSpec(wave: number, scale: number, random: () => number): WaveSpec {
  const c = waveCounts(wave, scale);
  const light: ZombieKind[] = [
    ...Array<ZombieKind>(c.walker).fill('walker'),
    ...Array<ZombieKind>(c.runner).fill('runner'),
  ];
  for (let i = light.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [light[i], light[j]] = [light[j]!, light[i]!];
  }
  const queue = [...light];
  const half = Math.floor(light.length / 2);
  for (let i = 0; i < c.brute; i++)
    queue.splice(half + Math.floor(((i + 1) * (light.length - half)) / (c.brute + 1)) + i, 0, 'brute');
  return {
    wave,
    queue,
    spawnEveryS: Math.max(0.55, 1.7 - wave * 0.12),
    maxAlive: Math.min(7 + wave * 2, 22),
  };
}

export type HordePhase = 'calm' | 'wave' | 'won' | 'lost';

/** The run's state machine. */
export class HordeDirector {
  phase: HordePhase = 'calm';
  /** The wave now fighting, or about to start (1-based). */
  wave = 1;
  kills = 0;
  /** Seconds until the next wave starts (calm phase). */
  calmS = FIRST_WAVE_DELAY_S;
  private spec: WaveSpec | null = null;
  private next = 0;
  private spawnTimerS = 0;
  /** Set when a wave was just cleared (the HUD announces it), until the next wave starts. */
  cleared = false;

  constructor(
    private readonly scale: number,
    private readonly random: () => number,
    /** Waves to clear to win; `null` is Endless, which never ends in a win. */
    readonly finalWave: RunLength = FINAL_WAVE,
  ) {}

  /** Zombies still to come in this wave (not yet sent). */
  get queued(): number {
    return this.spec ? this.spec.queue.length - this.next : 0;
  }

  /** Zombies the player still has to put down this wave: those on the way plus those alive. */
  remaining(alive: number): number {
    return this.queued + alive;
  }

  onKill(): void {
    this.kills++;
  }

  lose(): void {
    if (this.phase !== 'won') this.phase = 'lost';
  }

  /** One step: returns the zombies to send now. */
  step(dt: number, alive: number): ZombieKind[] {
    if (this.phase === 'won' || this.phase === 'lost') return [];
    if (this.phase === 'calm') {
      this.calmS -= dt;
      if (this.calmS > 0) return [];
      this.spec = waveSpec(this.wave, this.scale, this.random);
      this.next = 0;
      this.spawnTimerS = 0;
      this.cleared = false;
      this.phase = 'wave';
    }
    const spec = this.spec!;
    const out: ZombieKind[] = [];
    this.spawnTimerS -= dt;
    let room = spec.maxAlive - alive;
    while (this.spawnTimerS <= 0 && this.next < spec.queue.length && room > 0) {
      out.push(spec.queue[this.next++]!);
      room--;
      this.spawnTimerS += spec.spawnEveryS;
    }
    if (this.spawnTimerS < 0) this.spawnTimerS = 0;
    if (this.next >= spec.queue.length && alive + out.length === 0) {
      if (this.finalWave !== null && this.wave >= this.finalWave) this.phase = 'won';
      else {
        this.wave++;
        this.phase = 'calm';
        this.calmS = INTERMISSION_S;
        this.cleared = true;
      }
    }
    return out;
  }
}
