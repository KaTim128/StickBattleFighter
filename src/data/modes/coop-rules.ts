/**
 * Zombie Survival co-op rules (owner, 20/12/2026; docs/design/ZOMBIE_COOP_DESIGN.md, TD-330). Plain data: every number the co-op waves, scaling, revive and boss
 * rules use, so balance changes are edits here, not code.
 */
export type CoopZombieKind = 'walker' | 'runner' | 'brute' | 'crawler' | 'charger' | 'tongue';

export const COOP_RULES = {
  minPlayers: 2,
  maxPlayers: 4,
  /** Zombie count multiplier per extra player: 1 + countPerExtra x (players - 1). */
  countPerExtra: 0.6,
  /** Zombie hit points per extra player. */
  hpPerExtra: 0.25,
  /** Boss hit points per extra player. */
  bossHpPerExtra: 0.8,
  /** Most zombies alive at once (not counting bosses), solo and in a squad. */
  maxAliveSolo: 22,
  maxAliveSquad: 30,
  /** On a lite-tier device the cap is multiplied by this (owner default 3: fewer on weaker phones). */
  liteCapScale: 0.7,
  /** The next wave's zombies never appear closer than this to any living player, metres. */
  spawnMinM: 9,
  /** A zombie keeps its target unless another player is this much closer, metres. */
  retargetGainM: 2.5,
  /** A zombie already touching a player makes that player look this much further to its packmates, metres. */
  crowdPenaltyM: 1.5,
  /** Revive: seconds a teammate must stay next to a downed player, how close, and how often per player per wave. */
  reviveS: 3,
  reviveRangeM: 1.6,
  revivesPerWave: 1,
  /** A downed player left unrevived is out until the next wave, then returns with this share of maximum health. */
  returnHpShare: 0.4,
  /** Every living player heals this share of maximum health when a wave is cleared. */
  secondWind: 0.3,
} as const;

/**
 * How likely each kind is among a wave's ordinary zombies: weight by first wave it appears and a weight that grows (or not) with the wave. Walkers dominate early;
 * the dangerous kinds come in later. `maxAlive` limits how many of a kind stand at once (a squad is never pinned down by tongues alone).
 */
export interface KindRule {
  readonly from: number;
  readonly base: number;
  readonly perWave: number;
  readonly maxAlive: number;
}

export const COOP_KINDS: Readonly<Record<CoopZombieKind, KindRule>> = {
  walker: { from: 1, base: 10, perWave: -0.6, maxAlive: 99 },
  runner: { from: 2, base: 3, perWave: 0.5, maxAlive: 99 },
  brute: { from: 3, base: 1.5, perWave: 0.35, maxAlive: 6 },
  crawler: { from: 3, base: 2, perWave: 0.35, maxAlive: 10 },
  charger: { from: 4, base: 1.5, perWave: 0.3, maxAlive: 5 },
  tongue: { from: 5, base: 1.5, perWave: 0.25, maxAlive: 2 },
};

/** A boss at the end of every wave: which zombie it is a boss version of, per wave band. Wave 10 is the unique final boss. */
export const COOP_BOSSES: readonly { readonly fromWave: number; readonly id: string; readonly base: string }[] = [
  { fromWave: 1, id: 'boss-walker', base: 'walker' },
  { fromWave: 4, id: 'boss-brute', base: 'brute' },
  { fromWave: 7, id: 'boss-gutrot', base: 'gutrot' },
  { fromWave: 10, id: 'boss-final', base: 'final' },
];

/** The character each co-op zombie kind is played by (the Tongue Zombie joins when its tether ability is built). */
export const COOP_CHARACTER: Readonly<Partial<Record<CoopZombieKind, string>>> = {
  walker: 'zombie-walker',
  runner: 'zombie-runner',
  brute: 'zombie-brute',
  crawler: 'zombie-crawler',
  charger: 'zombie-charger',
};
