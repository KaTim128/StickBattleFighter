import type { UltimateCharge } from './ability-def';

/**
 * How hard each ultimate is to charge (master plan Phase 1 B10, owner: "the max out percentage to get
 * the ult depends on how good the ult is: if it is strong or provides a strong advantage then it
 * should take a longer time to charge up"). One table, one rule: an ultimate's meter fills at the base
 * rate divided by its power, so power 1 charges as the baseline and power 1.5 takes 1.5 times as long.
 * Change an ultimate's strength here and its charge follows.
 *
 * Why each rating (judged on what the ultimate does for how long):
 * - Eclipse of the Damned 1.45: a very wide seal that binds and crushes everyone left in it, but he is rooted for a 3.5 s count anyone can run from.
 * - Hunting Frenzy 0.9: only 4 s, but the whole arena goes dark for the opponent and he is 17% faster.
 * - Undead Army 1.0: two frail, stun-free skeletons per cast, never more than four.
 * - Plague Bloom 1.2: a huge toxic burst, but its strength is two stacks of poison, and a full second of warning.
 * - Hailing Light 1.25: a wide circle of falling light, up to 28 bolts, he is stuck rising in place for 3.2 s.
 * - Final Judgement 1.3: untouchable for about 2 s and a 112 damage blow that cannot be dodged once the rush starts.
 * - Mindstorm 1.3: a 2.2 s field of eight flung objects and a 60 damage explosion, but he is rooted and exposed throughout.
 * - The Masterpiece 1.35: 3 s of drawing that any hurt spoils, then an 18 s monster of 620 health with four slow, telegraphed attacks that opponents can beat.
 * - Berserker Awakening 1.2: 12 s of up to 30% more damage and attack speed by how hurt he is (no defence), and his slow body and short moves stay as they were.
 * - Grand Illusion 1.3: no damage of its own; false images that stagger whoever strikes them (as Illusion Surgery).
 * - Rampage Mode 1.3: 8 s of 40% more defence, cooldowns 25% sooner, 15% faster and a shockwave.
 * - Relentless Barrage 1.3: 6 s of a blow every 0.25 s that nothing can interrupt, but he only walks at 30% speed and can still be hurt.
 * - Bat Tempest 1.3: four wide swarms thrown one after another; each can be dodged or sidestepped.
 * - Akar Bisa 1.25: a 3.2 s steerable root that poisons and weakens, but it is narrow, slow to turn and he is rooted while it lasts; a hit breaks it.
 * - Tectonic Cataclysm 1.3: a wide circle with nine telegraphed pillars and a huge final one, but he is rooted for the cast and the warnings give time to leave.
 * - Shatterwave 1.4: three waves up to 11 m, 340 damage if all land, but he is rooted throughout and each can be dodged or blocked by cover.
 * - Blue Inferno 1.4: 10 s of +70% damage, cooldowns 30% sooner and 15% faster.
 */
export const ULTIMATE_POWER = {
  huntingFrenzy: 0.9,
  eclipseOfTheDamned: 1.45,
  jadeMonkeyKing: 1.25,
  plagueBloom: 1.2,
  undeadArmy: 1.0,
  zombieSwarm: 1.1,
  hailingLight: 1.25,
  finalJudgement: 1.3,
  mindstorm: 1.3,
  laserPylons: 1.5,
  shatterwave: 1.4,
  timeStop: 1.5,
  crystalSovereign: 1.3,
  masterpiece: 1.35,
  grandIllusion: 1.3,
  berserkerAwakening: 1.2,
  voltOverdrive: 1.1,
  batTempest: 1.3,
  rajaPaya: 1.25,
  machineGunRampage: 1.3,
  humanSickleBeyblade: 1.3,
  rampageMode: 1.3,
  relentlessBarrage: 1.3,
  blueFire: 1.4,
  tectonicCataclysm: 1.3,
  // Ex Boyfriend 1.3: eight seconds of a whole second fighter on her side, so it is paid for with a full meter like the other summons.
  exBoyfriend: 1.3,
  oceansWrath: 1.3,
  // Illusion Surgery 1.3 (the id is Critical Point's): about 150 damage that needs him to close in, then five seconds of deception.
  puncturePoint: 1.3,
  callOfTheAncients: 1.2,
  // Infinite Drop 1.3: once caught the whole loop and slam are certain, but the floor portal can be walked off before it takes anyone.
  infiniteDrop: 1.3,
  // Celestial Annihilation 1.4: the hardest single blast, but a long, loud wind-up that any hit breaks.
  celestialAnnihilation: 1.4,
  // Stolen Persona 1.2: no damage itself; 12 s of the opponent's own moves at 90%, behind a shield.
  stolenPersona: 1.2,
  // Shadow Realm 1.25: 10 s of an arena only he can see across, against slowed opponents, but no damage of its own.
  shadowExecution: 1.25,
} as const;

export type UltimateId = keyof typeof ULTIMATE_POWER;

/** The baseline meter rates (power 1): percent per point of damage dealt and taken, and per second. */
export const BASE_CHARGE = { max: 100, perDamageDealt: 0.25, perDamageTaken: 0.2, perSecond: 1 } as const;

/** The meter for an ultimate: the baseline rates, slower the stronger it is. */
export function chargeFor(id: UltimateId): UltimateCharge {
  const power = ULTIMATE_POWER[id];
  return {
    max: BASE_CHARGE.max,
    perDamageDealt: BASE_CHARGE.perDamageDealt / power,
    perDamageTaken: BASE_CHARGE.perDamageTaken / power,
    perSecond: BASE_CHARGE.perSecond / power,
  };
}
