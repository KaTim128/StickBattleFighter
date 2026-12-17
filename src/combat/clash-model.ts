import { CLASH, scaleBy } from '../data/combat/clash';
import { CLASH_MODEL, CLASH_TRAITS, type ClashContext, type ClashTraitId } from '../data/combat/clash-model';

/**
 * Clash strength, win chance, tapping and simulation (owner request 17/12/2026). Pure functions of a fighter's data and `CLASH_MODEL`: the game, the admin
 * panel's breakdown and the simulator all call these, so what the panel shows is what a clash uses and nothing is hidden.
 */
export interface ClashFighter {
  readonly id?: string;
  readonly combatStyle?: string;
  readonly power?: number;
  readonly defence?: number;
  readonly multipliers: {
    readonly clashPower: number;
    readonly clashParry?: number;
    readonly clashModifier?: number;
    readonly heavyFists?: number;
    readonly powerfulKicks?: number;
    readonly grapplingExpertise?: number;
  };
  readonly body: { readonly massKg: number };
}

export interface ClashLine {
  readonly key: string;
  readonly label: string;
  /** What this line adds to the clash points (the base line is the starting point; weight and the rest are changes to it). */
  readonly points: number;
  /** The setting behind it, for the panel to show ("" when it comes from a built-in rule). */
  readonly source: string;
}

export interface ClashBreakdown {
  readonly lines: readonly ClashLine[];
  /** The sum of every line: exactly what `clashFactor` returns and a clash uses. */
  readonly final: number;
}

/** The weight term: heavier is stronger (kept inside the model's limits). */
export function weightTerm(massKg: number): number {
  const w = CLASH_MODEL.weight;
  return Math.min(w.max, Math.max(w.min, (massKg / w.refKg) ** w.exponent));
}

/** Every contribution to a fighter's clash points, line by line. `final` is the sum of the lines. */
export function clashBreakdown(def: ClashFighter, context: ClashContext = 'punch'): ClashBreakdown {
  const m = def.multipliers;
  const base = m.clashPower;
  const w = weightTerm(def.body.massKg);
  const traitTerm = CLASH_TRAITS.reduce(
    (sum, [id]) => sum + (m[id as ClashTraitId] ?? 0) * CLASH_MODEL.traitWeight[context][id],
    0,
  );
  const terms: { key: string; label: string; term: number; source: string }[] = [
    {
      key: 'parry',
      label: 'Martial art proficiency (parry bonus)',
      term: m.clashParry ?? 0,
      source: 'multipliers.clashParry',
    },
    {
      key: 'style',
      label: `Fighting style (${def.combatStyle ?? 'none'})`,
      term: CLASH_MODEL.style[def.combatStyle ?? ''] ?? 0,
      source: 'clash.style.<style>',
    },
    {
      key: 'strength',
      label: 'Physical strength (Power)',
      term: CLASH_MODEL.strengthPerPower * ((def.power ?? 1) - 1),
      source: 'clash.strengthPerPower',
    },
    {
      key: 'durability',
      label: 'Durability (Defence)',
      term: CLASH_MODEL.durabilityPerDefence * ((def.defence ?? 1) - 1),
      source: 'clash.durabilityPerDefence',
    },
    { key: 'traits', label: 'Special traits in this clash', term: traitTerm, source: 'multipliers.<trait>' },
    { key: 'modifier', label: 'Custom modifier', term: m.clashModifier ?? 0, source: 'multipliers.clashModifier' },
  ];
  // The terms are added together inside one (1 + terms) factor, so no rule multiplies another; each line is that term's share of the final points.
  const sum = terms.reduce((acc, t) => acc + t.term, 0);
  const floored = Math.max(-0.9, sum);
  const lines: ClashLine[] = [
    { key: 'base', label: 'Base clash power', points: base, source: 'multipliers.clashPower' },
    { key: 'weight', label: `Weight (${def.body.massKg} kg)`, points: base * (w - 1), source: 'body.massKg' },
    ...terms.map((t) => ({ key: t.key, label: t.label, points: base * w * t.term, source: t.source })),
  ];
  if (floored !== sum)
    lines.push({ key: 'floor', label: 'Kept above zero', points: base * w * (floored - sum), source: '' });
  return { lines, final: lines.reduce((s, l) => s + l.points, 0) };
}

/** How strongly a fighter wins a clash (a multiplier on its tapping): the sum of its breakdown. */
export function clashFactor(def: ClashFighter, context: ClashContext = 'punch'): number {
  return clashBreakdown(def, context).final;
}

export interface WinChance {
  readonly a: number;
  readonly b: number;
}

/**
 * The estimated chance that A wins: A^d / (A^d + B^d) (d = diminishing returns, 1 = plain A / (A + B)), pulled toward 50% by the randomness setting
 * (which can shrink an edge but never flips it), then kept inside the probability limits. The two chances always add up to 100%.
 */
export function winChance(factorA: number, factorB: number): WinChance {
  const p = CLASH_MODEL.probability;
  const a = Math.max(1e-6, factorA) ** p.diminishing;
  const b = Math.max(1e-6, factorB) ** p.diminishing;
  let chance = a / (a + b);
  chance = chance * (1 - p.randomness) + 0.5 * p.randomness;
  chance = Math.min(p.maxP, Math.max(p.minP, chance));
  return { a: chance, b: 1 - chance };
}

/**
 * How much of the finisher the loser takes off (negative = takes more): `maxReduction` at `fullTaps` taps or more, `-noTapExtra` at `minTaps` or fewer.
 * Damage = base x (1 - mitigation).
 */
export function tappingMitigation(taps: number): number {
  const t = CLASH_MODEL.tapping;
  const k = Math.min(1, Math.max(0, (taps - t.minTaps) / Math.max(1, t.fullTaps - t.minTaps)));
  return -t.noTapExtra + (t.maxReduction + t.noTapExtra) * k;
}

/** The finisher damage for a gap, with the loser's tapping applied. */
export function clashDamage(gap: number, loserTaps: number): number {
  return scaleBy(CLASH.finishDamage, gap) * (1 - tappingMitigation(loserTaps));
}
