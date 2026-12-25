/**
 * Punch Clash strength model (owner request 17/12/2026, Clash Admin Panel). Every number that decides how strongly a fighter wins a clash is listed here
 * or on the fighter, and `clashBreakdown` (src/combat/clash-model.ts) adds them up in the open: the admin panel and the game use that one function.
 *
 * The defaults reproduce the earlier formula exactly (`clashPower x weight term x (1 + clashParry)`): every added contribution starts at 0, so no fighter
 * changes until the administrator sets a value. The settings registry lets the administrator change them (Local Save, Public Save).
 */
export type ClashContext = 'punch' | 'kick' | 'grapple';
export const CLASH_CONTEXTS: readonly ClashContext[] = ['punch', 'kick', 'grapple'];
export const CLASH_CONTEXT_LABEL: Readonly<Record<ClashContext, string>> = {
  punch: 'Punch clash (in the game)',
  kick: 'Kick clash',
  grapple: 'Grapple clash',
};

/** The fighting styles that get a clash bonus of their own (a style a fighter does not have adds nothing). */
export const CLASH_STYLES = [
  ['taekwondo', 'Taekwondo'],
  ['karate', 'Karate'],
  ['boxing', 'Boxing'],
  ['muay-thai', 'Muay Thai'],
  ['judo', 'Judo'],
  ['wrestling', 'Wrestling'],
  ['kickboxing', 'Kickboxing'],
  ['silat', 'Silat'],
] as const;

/** Special traits a fighter can have (a number of 0 or more on its stats, `multipliers.<id>`). */
export const CLASH_TRAITS = [
  ['heavyFists', 'Heavy Fists'],
  ['powerfulKicks', 'Powerful Kicks'],
  ['grapplingExpertise', 'Grappling Expertise'],
] as const;
export type ClashTraitId = (typeof CLASH_TRAITS)[number][0];

export const CLASH_MODEL = {
  /** The weight term: (mass / refKg) ^ exponent, kept between min and max (heavier wins more). */
  weight: { refKg: 80, exponent: 0.2, min: 0.92, max: 1.12 },
  /** Added to the fighter's multiplier per 1.0 above (or below) a normal Power / Defence of 1. 0 = it does not count. */
  strengthPerPower: 0,
  durabilityPerDefence: 0,
  /** Added to the multiplier when the fighter's fighting style is this one. */
  style: {
    taekwondo: 0,
    karate: 0,
    boxing: 0,
    'muay-thai': 0,
    judo: 0,
    wrestling: 0,
    kickboxing: 0,
    silat: 0,
  } as Record<string, number>,
  /** How much of each trait counts in each kind of clash (1 = all of it): kicks matter in kick clashes, grappling in grapple clashes. */
  traitWeight: {
    punch: { heavyFists: 1, powerfulKicks: 0.25, grapplingExpertise: 0.25 },
    kick: { heavyFists: 0.25, powerfulKicks: 1, grapplingExpertise: 0.25 },
    grapple: { heavyFists: 0.25, powerfulKicks: 0.25, grapplingExpertise: 1 },
  } as Record<ClashContext, Record<ClashTraitId, number>>,
  /** The win-chance estimate: A^d / (A^d + B^d) pulled toward 50% by `randomness`, then kept inside the limits. */
  probability: { diminishing: 1, randomness: 0, minP: 0.02, maxP: 0.98 },
  /**
   * How the shape a fighter is in when the clash begins changes its strength (owner, 26/12/2026; `clashCondition`). Each is the most that one thing can add
   * or take away; `limit` is the most they can all come to, so a clash can always still go either way.
   */
  condition: {
    /** Below this share of its health a fighter tires; with none left it has lost all of `health`. */
    tiredBelow: 0.6,
    health: 0.1,
    /** Share of its change in damage dealt (weakness, raised power) that counts, and the most it can come to. */
    powerShare: 0.3,
    power: 0.1,
    /** The same for its speed (slowed, hastened) and for how well it stands blows (broken defence, a tough skin). */
    speedShare: 0.2,
    speed: 0.05,
    guardShare: 0.15,
    guard: 0.05,
    /** Lost while it cannot see, and while it burns, bleeds or is poisoned. */
    blind: 0.05,
    pain: 0.03,
    limit: 0.15,
  },
  /** How much faster or slower than usual an AI fighter taps from one clash to the next (0.15 = up to 15%), so its data alone never settles one. */
  formSwing: 0.15,
  /** Unevenness of each side's tapping rhythm in a real clash (0.25 = each beat varies by up to 25% either way). */
  rhythmJitter: 0.25,
  /**
   * Tapping and damage (`damage = base x (1 - mitigation)`): a loser who tapped at least `fullTaps` times takes `maxReduction` less; one who tapped
   * `minTaps` times or fewer takes `noTapExtra` more; in between it slides. The base is the finisher damage (`CLASH.finishDamage`).
   */
  tapping: { maxReduction: 0.3, noTapExtra: 0.25, minTaps: 4, fullTaps: 20 },
} as const;
