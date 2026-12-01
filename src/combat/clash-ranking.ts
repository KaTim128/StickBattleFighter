import { clashFactor } from './clash';

/**
 * Clash advantage, derived from the real Clash formula and each fighter's data (owner spec 7.7 / 10.4): nothing here is typed in. The factor is
 * `clashPower x weight term x (1 + clashParry)` (`clashFactor`); weight is `massKg`, and the martial art counts through `clashParry`.
 * It is a baseline: the clash itself is decided by who mashes faster, so a higher factor shifts the odds, never settles them.
 */
export interface ClashSubject {
  readonly id: string;
  readonly combatStyle: string;
  readonly multipliers: { readonly clashPower: number; readonly clashParry?: number };
  readonly body: { readonly massKg: number };
}

export interface ClashEntry {
  readonly id: string;
  readonly weightKg: number;
  readonly style: string;
  readonly factor: number;
}

export function clashEntry(def: ClashSubject): ClashEntry {
  return { id: def.id, weightKg: def.body.massKg, style: def.combatStyle, factor: clashFactor(def) };
}

/** Strongest first (ties keep the order given). */
export function rankClash(entries: readonly ClashEntry[]): ClashEntry[] {
  return [...entries].sort((a, b) => b.factor - a.factor);
}

/**
 * Expected share of the power bar for `a` against `b` when both tap at the same rate: a's factor over the sum. Above 0.5 favours `a`;
 * within the stalemate band (`data/combat/clash.ts`) nobody wins.
 */
export function clashShare(a: ClashEntry, b: ClashEntry): number {
  return a.factor / (a.factor + b.factor);
}
