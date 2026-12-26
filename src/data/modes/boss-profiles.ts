import type { BossRules, BossTraits } from './boss-rules';

/**
 * Every fighter is a different boss (owner, 18/12/2026: "each boss has its own different strengths and weaknesses, make them all unique"). A profile scales the
 * Boss Battle figures (`BOSS_RULES`, `BOSS_TRAITS`) for that fighter, so the administrator's game-wide boss settings still move every boss together, and gives
 * it one signature strength and one signature weakness, shown on the Boss Battle screen. A factor of 1 (or none) keeps the shared figure. The administrator's
 * own per-boss figures (Game Configuration, Boss: <name>) replace the result.
 */
export interface BossProfile {
  readonly strength: string;
  readonly weakness: string;
  readonly rules?: Partial<Record<keyof BossRules, number>>;
  readonly traits?: Partial<Record<BossProfileTrait, number>>;
}

/** The traits a profile (and the administrator) may set per boss; the opponent-count health rule and the screen weight stay game-wide. */
export type BossProfileTrait = Exclude<keyof BossTraits, 'extraFoeHealth' | 'impactScale'>;

export const BOSS_PROFILES: Readonly<Record<string, BossProfile>> = {
  aerion: {
    strength: 'Rides the wind: keeps far more of its speed and agility than any other boss',
    weakness: 'A light frame: less health, and blows push it further',
    rules: { healthMultiplier: 0.8, speedMultiplier: 1.2 },
    traits: { agility: 1.45, knockbackTaken: 1.6 },
  },
  aquaris: {
    strength: 'Flowing guard: stuns barely hold it',
    weakness: 'Soft, flowing blows: 10% less damage',
    rules: { cooldownMultiplier: 0.87, damageMultiplier: 0.9 },
    traits: { stunTaken: 0.6 },
  },
  bohemeth: {
    strength: 'Immovable grappler: hardly pushed at all, and throws people furthest',
    weakness: 'The slowest feet of any boss',
    rules: { speedMultiplier: 0.87 },
    traits: { knockbackTaken: 0.45, knockbackDealt: 1.15, agility: 0.82 },
  },
  chronos: {
    strength: 'Time on its side: quicker swings and shorter cooldowns',
    weakness: 'Fragile for a boss: less health',
    rules: { healthMultiplier: 0.85, cooldownMultiplier: 0.87 },
    traits: { pace: 1.12 },
  },
  crazella: {
    strength: 'A dancer even as a boss: nimble on her feet',
    weakness: 'Overcommits: a missed heavy blow leaves her open far longer',
    traits: { agility: 1.3, whiffRecoveryS: 1.5 },
  },
  puncture: {
    strength: 'Pinpoint strikes: every hit lands clean and hard',
    weakness: 'A fragile frame: less health',
    rules: { healthMultiplier: 0.9 },
    traits: { agility: 1.15 },
  },
  kahrok: {
    strength: 'A hunter for a boss: heavy blows that break a guard',
    weakness: 'Slow to recover: every swing leaves him open longer',
    traits: { knockbackDealt: 1.2, whiffRecoveryS: 1.3 },
  },
  geargrind: {
    strength: 'Machine armour and fast-recharging gadgets',
    weakness: 'Clunky: the worst at turning and braking',
    rules: { healthMultiplier: 1.1, cooldownMultiplier: 0.8, speedMultiplier: 0.87 },
    traits: { agility: 0.82 },
  },
  riftwalker: {
    strength: 'Portals that reload fast: hard to pin down',
    weakness: 'Light: less health than any mountain of a boss',
    rules: { healthMultiplier: 0.9, cooldownMultiplier: 0.82 },
    traits: { agility: 1.12 },
  },
  zanei: {
    strength: 'Quicker than any other boss, and his shadow arts come back fast',
    weakness: 'Almost no body: the least health of any boss, and he flies when hit',
    rules: { healthMultiplier: 0.85, cooldownMultiplier: 0.78, speedMultiplier: 1.08 },
    traits: { agility: 1.18, knockbackTaken: 1.15 },
  },
  goliath: {
    strength: 'A mountain: the most health of any boss, barely pushed',
    weakness: 'The slowest swings of any boss',
    rules: { healthMultiplier: 1.3, speedMultiplier: 0.87 },
    traits: { knockbackTaken: 0.6, pace: 0.87 },
  },
  gunsmith: {
    strength: 'Its guns reload fast and hit harder',
    weakness: 'Thin armour: less health, pushed further',
    rules: { healthMultiplier: 0.85, cooldownMultiplier: 0.87, damageMultiplier: 1.1 },
    traits: { knockbackTaken: 1.4 },
  },
  gutrot: {
    strength: 'Bloated bulk: deep health and heavier blows',
    weakness: 'Sluggish: stuns hold it longer',
    rules: { healthMultiplier: 1.2, damageMultiplier: 1.1 },
    traits: { stunTaken: 1.5 },
  },
  inferno: {
    strength: 'Blazing power: the hardest-hitting boss',
    weakness: 'Burns out: the longest cooldowns',
    rules: { damageMultiplier: 1.15, cooldownMultiplier: 1.07 },
    traits: { knockbackDealt: 1.08 },
  },
  inkmaster: {
    strength: 'The ink flows fast: shorter cooldowns',
    weakness: 'A smaller boss with less health',
    rules: { sizeMultiplier: 0.88, healthMultiplier: 0.9, cooldownMultiplier: 0.87 },
  },
  kenshiro: {
    strength: "A swordsman's precision: quick swings, and a miss costs him little",
    weakness: 'Less health, and blows push him further',
    rules: { healthMultiplier: 0.9, damageMultiplier: 1.05 },
    traits: { pace: 1.12, whiffRecoveryS: 0.65, knockbackTaken: 1.4 },
  },
  sorcerer: {
    strength: 'Deep well of magic: spells return sooner',
    weakness: 'Frail: less health and longer stuns when you get to him',
    rules: { healthMultiplier: 0.8, cooldownMultiplier: 0.82 },
    traits: { agility: 1.1, stunTaken: 1.4 },
  },
  mimic: {
    strength: 'Old hand at every shape: his forms return sooner',
    weakness: 'Frail: less health and longer stuns when caught as himself',
    rules: { healthMultiplier: 0.85, cooldownMultiplier: 0.85 },
    traits: { agility: 1.05, stunTaken: 1.3 },
  },
  magix: {
    strength: 'Tricks on tap: nimble, with shorter cooldowns',
    weakness: 'A conjurer, not a brawler: less health and longer stuns',
    rules: { healthMultiplier: 0.8, cooldownMultiplier: 0.87 },
    traits: { agility: 1.25, stunTaken: 1.35 },
  },
  necro: {
    strength: 'Undying: more health than most bosses',
    weakness: 'A slow shamble, and its spells take longest to return',
    rules: { healthMultiplier: 1.1, speedMultiplier: 0.87, cooldownMultiplier: 1.07 },
  },
  prismor: {
    strength: 'Crystal hide: hardly pushed or stunned',
    weakness: 'Brittle force: less damage, slower swings',
    rules: { damageMultiplier: 0.9 },
    traits: { knockbackTaken: 0.7, stunTaken: 0.75, pace: 0.94 },
  },
  psion: {
    strength: 'Mind over matter: powers return fastest',
    weakness: 'A frail body: less health, pushed further, slow to turn',
    rules: { healthMultiplier: 0.8, cooldownMultiplier: 0.8 },
    traits: { knockbackTaken: 1.4, agility: 0.9 },
  },
  quarrion: {
    strength: 'Solid rock: deep health, barely pushed',
    weakness: 'Stone-slow: slow feet, slow to turn',
    rules: { healthMultiplier: 1.2, speedMultiplier: 0.8 },
    traits: { knockbackTaken: 0.45, agility: 0.82 },
  },
  rampage: {
    strength: 'Titanic: the biggest boss, and its throws fly furthest',
    weakness: 'Huge, slow swings, and a long opening after a miss',
    rules: { sizeMultiplier: 1.12, healthMultiplier: 1.2 },
    traits: { knockbackDealt: 1.23, pace: 0.87, whiffRecoveryS: 1.5 },
  },
  rawa: {
    strength: 'Silat footwork: agile, and stuns barely hold',
    weakness: 'Lighter blows and less health',
    rules: { healthMultiplier: 0.9, damageMultiplier: 0.9 },
    traits: { agility: 1.27, stunTaken: 0.75 },
  },
  reson: {
    strength: 'Shockwaves: its blows push hardest after Titan, with shorter cooldowns',
    weakness: 'Less health, and stuns hold it longer',
    rules: { healthMultiplier: 0.85, cooldownMultiplier: 0.87 },
    traits: { knockbackDealt: 1.15, stunTaken: 1.25 },
  },
  wraithwitch: {
    strength: 'A warden: hits hard and is hard to knock about',
    weakness: 'Slow to close the gap, with no way to slip a corner',
    rules: { healthMultiplier: 1, speedMultiplier: 0.92, damageMultiplier: 1.12 },
    traits: { knockbackTaken: 0.7 },
  },
  spiritualmonk: {
    strength: 'High abbot: his calls and his great hand come back sooner',
    weakness: 'Little health of his own, and he barely outwalks anyone',
    rules: { healthMultiplier: 0.88, speedMultiplier: 0.95, cooldownMultiplier: 0.8 },
    traits: { stunTaken: 1.15 },
  },
  shroud: {
    strength: 'A hunter: faster on its feet, and hits harder',
    weakness: 'The least health of any boss, and pushed further',
    rules: { healthMultiplier: 0.75, speedMultiplier: 1.13, damageMultiplier: 1.15 },
    traits: { knockbackTaken: 1.6 },
  },
  vesper: {
    strength: 'Night stalker: faster and more agile than most bosses',
    weakness: 'Less health, and blows push it further',
    rules: { healthMultiplier: 0.85, speedMultiplier: 1.13 },
    traits: { agility: 1.18, knockbackTaken: 1.4 },
  },
  vexoris: {
    strength: 'Toxic resilience: stuns barely hold, and its brews return fast',
    weakness: 'Weaker blows and slower swings',
    rules: { cooldownMultiplier: 0.87, damageMultiplier: 0.9 },
    traits: { stunTaken: 0.75, pace: 0.94 },
  },
  voltar: {
    strength: 'Lightning reflexes: quick swings, quick to turn',
    weakness: 'Less health, and stuns hold it longer',
    rules: { healthMultiplier: 0.8 },
    traits: { pace: 1.12, agility: 1.18, stunTaken: 1.35 },
  },
};
