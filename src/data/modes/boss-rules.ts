/**
 * Boss Battle numbers (owner request 17/12/2026). A boss is a normal fighter wearing these modifiers: the fighter's own statistics are never overwritten
 * (`bossDef` builds a modified copy for the fight). The administrator edits them in Game Configuration (settings registry); `BOSS_OVERRIDES` holds a boss that
 * needs its own figures (empty: every boss uses the defaults).
 */
export interface BossRules {
  /** Drawn and collision size, a uniform scale so proportions are kept. */
  sizeMultiplier: number;
  /** Health multiplier. */
  healthMultiplier: number;
  /** Walking and running speed multiplier (below 1 = slower). */
  speedMultiplier: number;
  /** Ability cooldown multiplier (above 1 = longer). */
  cooldownMultiplier: number;
  /** Damage multiplier for the boss's own blows and abilities. */
  damageMultiplier: number;
}

export const BOSS_RULES: BossRules = {
  sizeMultiplier: 1.6,
  healthMultiplier: 3,
  speedMultiplier: 0.75,
  cooldownMultiplier: 1.5,
  damageMultiplier: 1,
};

/** Red glow around a boss. */
export const BOSS_AURA_COLOUR = 0xff2a1a;

/** Per-boss exceptions (fighter id to the fields it changes). */
export const BOSS_OVERRIDES: Record<string, Partial<BossRules>> = {};

export function bossRulesFor(id: string): BossRules {
  return { ...BOSS_RULES, ...(BOSS_OVERRIDES[id] ?? {}) };
}
