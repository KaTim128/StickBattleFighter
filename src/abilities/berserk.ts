/**
 * Berserker scaling (owner request 17/12/2026, Bohemeth): bonuses that grow as health falls. A tier applies while health is at or above its `minHpFrac`, so 75% exactly is
 * still the first tier ("100-75%") and one point lower is the second. Bonuses are read fresh from the current health every time they are used: nothing is stored or stacked, so
 * healing lowers them again and they can never change a base stat.
 */
export interface BerserkTier {
  /** The tier holds while health is at or above this share of maximum (0..1); the last tier holds below the one before it. */
  readonly minHpFrac: number;
  /** Extra damage as a fraction (0.1 = 10% more). */
  readonly damage: number;
  /** Extra attack speed as a fraction. */
  readonly attackSpeed: number;
}

/** Berserker Rage (always on): 0% at full health to +55% damage and +40% attack speed under 10%. */
export const BERSERKER_RAGE: readonly BerserkTier[] = [
  { minHpFrac: 0.75, damage: 0, attackSpeed: 0 },
  { minHpFrac: 0.5, damage: 0.1, attackSpeed: 0.08 },
  { minHpFrac: 0.25, damage: 0.25, attackSpeed: 0.18 },
  { minHpFrac: 0.1, damage: 0.4, attackSpeed: 0.3 },
  { minHpFrac: -1, damage: 0.55, attackSpeed: 0.4 },
];

/** Berserker Awakening (the ultimate, while it lasts): +10% at full health to +50% damage and +30% attack speed under 10%, never more. */
export const BERSERKER_AWAKENING: readonly BerserkTier[] = [
  { minHpFrac: 0.75, damage: 0.1, attackSpeed: 0.1 },
  { minHpFrac: 0.5, damage: 0.2, attackSpeed: 0.15 },
  { minHpFrac: 0.25, damage: 0.3, attackSpeed: 0.2 },
  { minHpFrac: 0.1, damage: 0.4, attackSpeed: 0.25 },
  { minHpFrac: -1, damage: 0.5, attackSpeed: 0.3 },
];

/** The most the ultimate can ever add, whatever its table says (owner, 22/12/2026: its power raised from 30% to 50%). */
export const AWAKENING_CAP = { damage: 0.5, attackSpeed: 0.3 } as const;

export function tierAt(tiers: readonly BerserkTier[], hpFrac: number): BerserkTier {
  return tiers.find((t) => hpFrac >= t.minHpFrac) ?? tiers[tiers.length - 1]!;
}

export interface BerserkFactors {
  /** Multiplier on damage dealt (1 = none). */
  readonly damage: number;
  /** Multiplier on attack speed (1 = none). */
  readonly attackSpeed: number;
}

/**
 * The two sources add together (1 + rage + awakening), never multiply: at most 2.05 damage and 1.70 speed, and the ultimate's own part is capped (`AWAKENING_CAP`).
 * `rage` / `awakening` are the tier tables in force (undefined: that source is off).
 */
export function berserkFactors(
  hpFrac: number,
  rage?: readonly BerserkTier[],
  awakening?: readonly BerserkTier[],
): BerserkFactors {
  const r = rage ? tierAt(rage, hpFrac) : null;
  const a = awakening ? tierAt(awakening, hpFrac) : null;
  return {
    damage: 1 + (r?.damage ?? 0) + Math.min(AWAKENING_CAP.damage, a?.damage ?? 0),
    attackSpeed: 1 + (r?.attackSpeed ?? 0) + Math.min(AWAKENING_CAP.attackSpeed, a?.attackSpeed ?? 0),
  };
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** The text of a table for a description, built from the numbers so it can never drift from them. */
export function tierText(tiers: readonly BerserkTier[]): string {
  const bands = ['above 75%', '75% to 50%', '50% to 25%', '25% to 10%', 'below 10%'];
  return tiers
    .map((t, i) => `${bands[i] ?? ''} health: +${pct(t.damage)} damage and +${pct(t.attackSpeed)} attack speed`)
    .join('; ');
}

/** What a fighter needs for its berserker bonus: current health, its passive and its running buff. */
export interface BerserkSource {
  readonly combatant: { readonly hp: number; readonly stats: { readonly maxHp: number } };
  readonly caster?: { readonly kit: { readonly passive?: { readonly berserk?: readonly BerserkTier[] } } } | null;
  readonly buff?: { readonly hpScaling?: readonly BerserkTier[] } | null;
}

/** A fighter's berserker factors right now, or undefined when it has neither source (the common case: nothing to compute). */
export function berserkOf(f: BerserkSource): BerserkFactors | undefined {
  const rage = f.caster?.kit.passive?.berserk;
  const awakening = f.buff?.hpScaling;
  if (!rage && !awakening) return undefined;
  return berserkFactors(f.combatant.hp / Math.max(1, f.combatant.stats.maxHp), rage, awakening);
}
