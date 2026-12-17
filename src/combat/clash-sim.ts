import { PunchClash } from './clash';
import { clashDamage } from './clash-model';

export interface SimSide {
  readonly factor: number;
  /** Taps per second this fighter manages (the same figure the AI uses). */
  readonly tapRate: number;
}

export interface SimResult {
  readonly runs: number;
  readonly winsA: number;
  readonly winsB: number;
  readonly stalemates: number;
  readonly avgGap: number;
  /** Average damage the loser takes, tapping applied, and what it would take had it not tapped at all. */
  readonly avgDamage: number;
  readonly avgDamageNoTap: number;
  /** How much damage tapping saved, 0..1 (1 - avgDamage / avgDamageNoTap). */
  readonly tappingEffect: number;
  /** Finished clashes by how clear the win was (gap under 15%, 15 to 40%, over 40%), and stalemates. */
  readonly outcomes: {
    readonly stalemate: number;
    readonly narrow: number;
    readonly clear: number;
    readonly dominant: number;
  };
}

function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Repeated clashes with the same `PunchClash` the game runs (both sides tapping at their rate times their clash factor, as the AI does). It reads
 * the settings and the numbers given and changes nothing.
 */
export function simulateClashes(a: SimSide, b: SimSide, runs = 200, seed = 1): SimResult {
  const rand = seeded(seed);
  let winsA = 0;
  let winsB = 0;
  let stalemates = 0;
  let gapSum = 0;
  let dmg = 0;
  let dmgNoTap = 0;
  let decided = 0;
  const outcomes = { stalemate: 0, narrow: 0, clear: 0, dominant: 0 };
  for (let i = 0; i < runs; i++) {
    const clash = new PunchClash(b.tapRate * b.factor, rand, a.tapRate * a.factor);
    let result = null;
    for (let step = 0; step < 2000 && !result; step++) result = clash.update(1 / 60).result;
    if (!result) continue;
    gapSum += result.gap;
    if (result.winner === null) {
      stalemates++;
      outcomes.stalemate++;
      continue;
    }
    decided++;
    if (result.winner === 'a') winsA++;
    else winsB++;
    const loserTaps = result.winner === 'a' ? result.tapsB : result.tapsA;
    dmg += clashDamage(result.gap, loserTaps);
    dmgNoTap += clashDamage(result.gap, 0);
    if (result.gap < 0.15) outcomes.narrow++;
    else if (result.gap < 0.4) outcomes.clear++;
    else outcomes.dominant++;
  }
  const avgDamage = decided ? dmg / decided : 0;
  const avgDamageNoTap = decided ? dmgNoTap / decided : 0;
  return {
    runs,
    winsA,
    winsB,
    stalemates,
    avgGap: runs ? gapSum / runs : 0,
    avgDamage,
    avgDamageNoTap,
    tappingEffect: avgDamageNoTap > 0 ? 1 - avgDamage / avgDamageNoTap : 0,
    outcomes,
  };
}
