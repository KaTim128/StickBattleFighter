/**
 * Boss Battle numbers (owner request 17/12/2026). A boss is a normal fighter wearing these modifiers: the fighter's own statistics are never overwritten
 * (`bossDef` builds a modified copy for the fight). The administrator edits them in Game Configuration (settings registry); `BOSS_OVERRIDES` holds a boss that
 * needs its own figures (empty: every boss uses the defaults).
 */
export interface BossRules {
  /** Drawn and collision size, a uniform scale so proportions are kept. */
  sizeMultiplier: number;
  /** Health multiplier against one opponent. */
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
  // Owner, 18/12/2026: balanced by the number of opponents (see BOSS_TRAITS.extraFoeHealth): 2× against one, 4.5× against two.
  healthMultiplier: 2,
  speedMultiplier: 0.75,
  cooldownMultiplier: 1.5,
  damageMultiplier: 1,
};

/**
 * What makes a boss play like a boss rather than a big fighter (owner, 18/12/2026: players may play as a boss). One set for every boss, AI or player, so a
 * boss against heroes and a boss against a boss follow the same rules; the administrator edits them in Game Configuration (Match Rules, Boss Battle).
 * Applied only where a fighter is made a boss (`bossDef`, `bossGuardOf`): no other mode or fighter is touched.
 */
export interface BossTraits {
  /** Share of a blow's push a boss takes (0 = none, 1 = a normal fighter's). */
  knockbackTaken: number;
  /** Share of a stun's length a boss suffers (a stun ability, a parry, lightning). Ordinary blows never flinch or floor it. */
  stunTaken: number;
  /** How fast it swings and casts, a share of normal: slower start-up and recovery. */
  pace: number;
  /** Share of normal acceleration, braking and dodge skill: slow to turn, slow to escape. */
  agility: number;
  /** Seconds a boss is left open after a heavy blow that hits nobody. */
  whiffRecoveryS: number;
  /** Extra health for every opponent beyond the first (0.5 = half as much again), so a boss stays a fair fight against one hero or two. */
  extraFoeHealth: number;
  /** How much harder a boss's own blows push. */
  knockbackDealt: number;
  /** How much harder a boss's blows shake the screen and freeze the moment of impact. */
  impactScale: number;
}

export const BOSS_TRAITS: BossTraits = {
  knockbackTaken: 0.35,
  stunTaken: 0.4,
  pace: 0.8,
  agility: 0.55,
  whiffRecoveryS: 0.6,
  extraFoeHealth: 1.25,
  knockbackDealt: 1.3,
  impactScale: 1.5,
};

/** Red glow around a boss. */
export const BOSS_AURA_COLOUR = 0xc2281c;

/**
 * Per-boss exceptions (fighter id to the fields it changes). A field left at 0 (the administrator's "use the default") inherits `BOSS_RULES`; any
 * positive value replaces it for that boss only (owner, 17/12/2026: every boss can be tuned on its own).
 */
export const BOSS_OVERRIDES: Record<string, Partial<BossRules>> = {};

export function bossRulesFor(id: string): BossRules {
  const own = BOSS_OVERRIDES[id] ?? {};
  const pick = (k: keyof BossRules): number => {
    const v = own[k];
    return typeof v === 'number' && v > 0 ? v : BOSS_RULES[k];
  };
  return {
    sizeMultiplier: pick('sizeMultiplier'),
    healthMultiplier: pick('healthMultiplier'),
    speedMultiplier: pick('speedMultiplier'),
    cooldownMultiplier: pick('cooldownMultiplier'),
    damageMultiplier: pick('damageMultiplier'),
  };
}
