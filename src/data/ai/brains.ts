import type { AbilitySlot, BeastKind } from '../../abilities/ability-def';

/**
 * Fighter AI brain designs (owner, 13/11/2026: "every stickman uses a unique AI brain designed
 * specifically around that fighter's personality, abilities, strengths, weaknesses and intended
 * combat style"). One design per fighter, keyed by its AI profile id, read by the shared
 * `FighterBrain`. A new fighter MUST get its own design here, made with its abilities (a test checks
 * every playable fighter has one, and that no two share one).
 */

/** What an ability is for in this fighter's game plan. */
export type TacticRole =
  | 'poke' // chip damage from range
  | 'gapClose' // close the distance
  | 'burst' // big damage up close
  | 'zone' // control space at range
  | 'control' // stun, pull or hold the target
  | 'curse' // weaken the target first
  | 'ambush' // appear behind the target
  | 'escape' // get out of danger
  | 'buff' // power up
  | 'summon'; // bring allies

export interface AbilityTactic {
  readonly role: TacticRole;
  /** Distance band where it is worth using, metres. */
  readonly minM: number;
  readonly maxM: number;
  /** How much it likes this ability (relative). */
  readonly weight: number;
  /** Only (or much more) when these hold. */
  readonly when?: {
    readonly targetHpBelow?: number;
    readonly selfHpBelow?: number;
    /** Only while somebody he has called stands with less than this share of its health. */
    readonly summonHpBelow?: number;
    /** Only while the target carries fewer than this many toxicity stacks (Vexoris does not pile on a poisoned foe). */
    readonly toxicityBelow?: number;
    readonly targetCursed?: boolean;
    readonly targetHelpless?: boolean;
    readonly targetAttacking?: boolean;
    readonly targetLocked?: boolean;
  };
  /** A lasting cooldown penalty carrier (Dead Arm): this many times as wanted while the target is not yet under it. */
  readonly untaxedBoost?: number;
}

export interface BrainDesign {
  /** One line on how it fights (shown to the admin, used in docs). */
  readonly style: string;
  /** A dedicated controller decides for this fighter instead of the shared brain's ability picking (`src/ai/portal-brain.ts`). */
  readonly controller?: 'portal';
  /** Where it likes to stand from its opponent, metres. */
  readonly preferredRangeM: readonly [number, number];
  /** Comes in on a curve rather than straight: the most the way in is turned aside, radians (scaled by how well the tier moves). */
  readonly weave?: number;
  /** Stays on a foe whose abilities are locked instead of slipping back out. */
  readonly pressWeakened?: boolean;
  /** How it moves at its range: straight in, circling, stalking in and out, or kiting away. */
  readonly movement: 'direct' | 'circle' | 'stalk' | 'kite';
  /** 0..1: how much it wants to fight with its fists or weapon when close. */
  readonly meleeBias: number;
  /** 0..1: how often a close blow is its heavy attack. */
  readonly heavyBias: number;
  /** How it defends an incoming attack it sees coming. */
  readonly defence: 'dodge' | 'block' | 'mixed';
  /** Below this share of health it backs off to its far range (0 = never). */
  readonly retreatBelowHp: number;
  /** Hit and run: after landing a burst it backs out for this long, seconds (0 = stays in). */
  readonly hitAndRunS: number;
  readonly tactics: Readonly<Record<AbilitySlot, AbilityTactic>>;
  /** Preferred chains: the second ability straight after the first lands. */
  readonly combos: readonly (readonly [AbilitySlot, AbilitySlot])[];
  /** Mimic: how each animal fights while he wears it. */
  readonly forms?: Readonly<Record<BeastKind, FormDesign>>;
}

/** An animal's own way of fighting: its three abilities, its range, and how it moves and defends. */
export type FormDesign = Omit<BrainDesign, 'style' | 'controller' | 'forms' | 'tactics'> & {
  readonly tactics: Readonly<Record<'a1' | 'a2' | 'a3', AbilityTactic>>;
};

export const BRAIN_DESIGNS: Readonly<Record<string, BrainDesign>> = {
  // Inferno: fire in every range. Pressures from mid range with fireballs and the beam, dashes in
  // through flame, then fights hand to hand and blows the close fight open with Flame Detonation;
  // the Eruption crashes down on a hurt or helpless opponent.
  'inferno-ai': {
    style: 'Fire at every range: ranged pressure, a dash in, close combat and a point-blank blast.',
    preferredRangeM: [1.2, 4.5],
    movement: 'circle',
    meleeBias: 0.65,
    heavyBias: 0.4,
    defence: 'mixed',
    retreatBelowHp: 0,
    hitAndRunS: 0,
    tactics: {
      a1: { role: 'poke', minM: 2.5, maxM: 10, weight: 1.2 },
      a2: { role: 'gapClose', minM: 3, maxM: 8, weight: 1 },
      a3: { role: 'zone', minM: 2, maxM: 6.5, weight: 0.9 },
      a4: { role: 'burst', minM: 0, maxM: 2.4, weight: 1.1 },
      // Blue Inferno (TD-080) is a buff: used once a fight is on, close enough to fight, not at the start.
      ult: { role: 'buff', minM: 0, maxM: 9, weight: 1.3, when: { selfHpBelow: 0.9 } },
    },
    combos: [
      ['a2', 'a4'],
      ['a1', 'a2'],
      ['ult', 'a4'],
    ],
  },
  // Vexoris: a poison specialist. Keeps mid range, builds toxicity with sprays and jars, sets traps in his way, steps
  // out through smoke when pressed and finishes the karate string with its poison splash. The tactics only spend an
  // ability on a target that can still use the stack (see `toxicityAbove`).
  'vexoris-ai': {
    style: 'Poison specialist: builds toxicity at mid range, area denial, karate string up close, smoke to reposition.',
    preferredRangeM: [1.8, 4],
    movement: 'circle',
    meleeBias: 0.75,
    heavyBias: 0.2,
    defence: 'dodge',
    retreatBelowHp: 0.3,
    hitAndRunS: 0.8,
    tactics: {
      a1: { role: 'poke', minM: 0, maxM: 3, weight: 1.2, when: { toxicityBelow: 20 } },
      a2: { role: 'zone', minM: 3, maxM: 9, weight: 1.2, when: { toxicityBelow: 20 } },
      a3: { role: 'zone', minM: 2.5, maxM: 6, weight: 1, when: { toxicityBelow: 15 } },
      a4: { role: 'gapClose', minM: 0, maxM: 4, weight: 0.9 },
      ult: { role: 'burst', minM: 0, maxM: 4.5, weight: 1.3, when: { toxicityBelow: 12 } },
    },
    combos: [
      ['a1', 'a4'],
      ['a2', 'a3'],
    ],
  },
  // Aerion: a mobile skirmisher. Tornado shots from range, dives to close, spins his wings on anyone close, gust shots to knock foes back.
  'aerion-ai': {
    style: 'Aerial skirmisher: tornado shots at range, dives in, wing spin on anyone close, fast and evasive.',
    preferredRangeM: [2.2, 5],
    movement: 'circle',
    meleeBias: 0.65,
    heavyBias: 0.25,
    defence: 'dodge',
    retreatBelowHp: 0.25,
    hitAndRunS: 0.9,
    tactics: {
      a1: { role: 'gapClose', minM: 3, maxM: 8, weight: 1.2 },
      a2: { role: 'burst', minM: 0, maxM: 2.2, weight: 1.3 },
      a3: { role: 'poke', minM: 2, maxM: 8.5, weight: 1.3 },
      a4: { role: 'poke', minM: 3, maxM: 11, weight: 1.2 },
      ult: { role: 'burst', minM: 0, maxM: 7, weight: 1.3 },
    },
    combos: [
      ['a2', 'a1'],
      ['a3', 'a2'],
    ],
  },
  // Kenshiro: a patient counter-attacker. Holds mid-range, parries when pressed, cuts in with Iaido, Shadow Step and Blade Tempest.
  'kenshiro-ai': {
    style: 'Counter-attacker: patient, parries when pressed, cuts in with precise strings, ultimate to finish.',
    preferredRangeM: [1.5, 2.8],
    movement: 'circle',
    meleeBias: 0.7,
    heavyBias: 0.3,
    defence: 'block',
    retreatBelowHp: 0.2,
    hitAndRunS: 0.6,
    tactics: {
      a1: { role: 'gapClose', minM: 1.2, maxM: 3.2, weight: 1.2 },
      a2: { role: 'buff', minM: 0, maxM: 2.2, weight: 1.1 },
      a3: { role: 'burst', minM: 0, maxM: 4, weight: 1.1 },
      a4: { role: 'gapClose', minM: 1.5, maxM: 6, weight: 1.3 },
      ult: { role: 'burst', minM: 0, maxM: 7, weight: 1.3 },
    },
    combos: [
      ['a1', 'a3'],
      ['a4', 'a3'],
    ],
  },
  // Psion: a ranged controller. Keeps his distance, crushes from range, raises furniture with his mind and throws it at the target, ruptures the air in front of him, holds a target in the air,
  // and rooted for his ultimate; the force wave and palm strikes only when something gets close.
  'psion-ai': {
    style:
      'Telekinetic controller: opens a gravity vortex to drag and fling, tosses furniture, ruptures the air, holds targets, backs away.',
    preferredRangeM: [3, 6],
    movement: 'circle',
    meleeBias: 0.35,
    heavyBias: 0.25,
    defence: 'dodge',
    retreatBelowHp: 0.3,
    hitAndRunS: 1,
    tactics: {
      a1: { role: 'zone', minM: 2, maxM: 8, weight: 1.3 },
      a2: { role: 'buff', minM: 0, maxM: 9, weight: 1.1 },
      a3: { role: 'burst', minM: 2, maxM: 8, weight: 1.5 },
      a4: { role: 'control', minM: 2, maxM: 6, weight: 1.1 },
      ult: { role: 'burst', minM: 0, maxM: 6, weight: 1.3 },
    },
    combos: [
      ['a2', 'a3'],
      ['a4', 'a1'],
    ],
  },
  // Inkmaster: a versatile summoner. Holds mid range, slashes ink waves, sends the serpent to hold a runner, draws the bull and a clone
  // early and lets them work while he keeps his distance, and draws the Masterpiece once the fight is on.
  'inkmaster-ai': {
    style: 'Ink summoner: waves at range, a serpent to hold, a bull and clone to help, a monster to finish.',
    preferredRangeM: [3, 6],
    movement: 'circle',
    meleeBias: 0.4,
    heavyBias: 0.25,
    defence: 'dodge',
    retreatBelowHp: 0.3,
    hitAndRunS: 1,
    tactics: {
      a1: { role: 'burst', minM: 0, maxM: 2.6, weight: 1.3 },
      a2: { role: 'control', minM: 2.5, maxM: 10, weight: 1.1 },
      a3: { role: 'zone', minM: 3, maxM: 10, weight: 1.2 },
      a4: { role: 'summon', minM: 0, maxM: 10, weight: 1.3 },
      ult: { role: 'summon', minM: 2, maxM: 8, weight: 1.2, when: { selfHpBelow: 0.95 } },
    },
    combos: [
      ['a4', 'a1'],
      ['a2', 'a1'],
    ],
  },
  // Magix: a trickster. Keeps his distance, throws the rabbit and the cards, slings himself in on the scarf hook, vanishes to close in
  // for a strike, and opens Grand Illusion once the fight is on.
  'magix-ai': {
    style:
      'Illusionist: rabbit and cards at range, a hat of surprises, vanish to strike, a hook to close in and Grand Illusion to finish.',
    preferredRangeM: [3.5, 7],
    movement: 'circle',
    meleeBias: 0.35,
    heavyBias: 0.2,
    defence: 'dodge',
    retreatBelowHp: 0.3,
    hitAndRunS: 1,
    tactics: {
      a1: { role: 'buff', minM: 4, maxM: 10, weight: 1.0 },
      a2: { role: 'zone', minM: 3, maxM: 10, weight: 1.2 },
      a3: { role: 'burst', minM: 2.5, maxM: 10, weight: 1.2 },
      a4: { role: 'gapClose', minM: 3, maxM: 10, weight: 1.3 },
      ult: { role: 'buff', minM: 0, maxM: 10, weight: 1.4 },
    },
    combos: [['a2', 'a3']],
  },
  // Bohemeth: a four-armed brawler. Walks straight in, claps to stop a charger, grabs for the spin or the uppercut up close, leaps in with
  // the smash, barrages anyone up close, and lights his fists once the fight is on.
  'bohemeth-ai': {
    style:
      'Heavyweight wrestler: straight in to grapple, a clap against charges, spin and uppercut up close, a leaping smash, a punching barrage up close.',
    preferredRangeM: [0, 1.4],
    movement: 'direct',
    meleeBias: 0.9,
    heavyBias: 0.45,
    defence: 'block',
    retreatBelowHp: 0,
    hitAndRunS: 0,
    tactics: {
      a1: { role: 'burst', minM: 0, maxM: 1.6, weight: 1.2 },
      a2: { role: 'burst', minM: 0, maxM: 1.6, weight: 1.4 },
      a3: { role: 'zone', minM: 0, maxM: 5, weight: 1.1 },
      a4: { role: 'gapClose', minM: 3, maxM: 8, weight: 1.2 },
      ult: { role: 'buff', minM: 0, maxM: 6, weight: 1.2, when: { selfHpBelow: 0.95 } },
    },
    combos: [
      ['a4', 'a2'],
      ['a1', 'a3'],
    ],
  },
  // Geargrind: a gadget fighter. Sets an attack drone first, punches with the rocket fist at range and
  // brawls close with the hydraulic arm; Overdrive when the enemy is within a rush, the Laser Pylons as his ultimate.
  'geargrind-ai': {
    style:
      'Combat engineer: sends out an attack drone, fires the rocket fist and repulsion blasts, kneels to charge the siege laser at range, rushes in with Overdrive and calls down the laser pylons.',
    preferredRangeM: [2, 4.5],
    movement: 'direct',
    meleeBias: 0.55,
    heavyBias: 0.3,
    defence: 'block',
    retreatBelowHp: 0,
    hitAndRunS: 0,
    tactics: {
      a1: { role: 'poke', minM: 1.5, maxM: 4.8, weight: 1.2 },
      a2: { role: 'burst', minM: 4.5, maxM: 18, weight: 1.0 },
      a3: { role: 'burst', minM: 0, maxM: 6.5, weight: 1.2 },
      a4: { role: 'poke', minM: 1.5, maxM: 11, weight: 0.9 },
      ult: { role: 'burst', minM: 0, maxM: 30, weight: 1.3 },
    },
    combos: [['a3', 'a1']],
  },
  // Gunsmith: a gunslinger. Keeps his distance, fires volleys, bounces a round off the walls, rolls out of trouble and finishes with a quickdraw.
  'gunsmith-ai': {
    style:
      'Gunslinger: keeps range, fires volleys and ricochets, rolls away from close fights, executes a wounded target.',
    preferredRangeM: [4, 7],
    movement: 'kite',
    meleeBias: 0.25,
    heavyBias: 0.2,
    defence: 'dodge',
    retreatBelowHp: 0.3,
    hitAndRunS: 1.2,
    tactics: {
      a1: { role: 'poke', minM: 2, maxM: 10, weight: 1.2 },
      a2: { role: 'burst', minM: 0.8, maxM: 5, weight: 1.4 }, // the shotgun: hardest up close
      a3: { role: 'poke', minM: 3, maxM: 12, weight: 1 },
      a4: { role: 'escape', minM: 0, maxM: 3, weight: 1.2 },
      ult: { role: 'burst', minM: 2, maxM: 10, weight: 1.2, when: { selfHpBelow: 0.95 } },
    },
    combos: [
      ['a2', 'a1'],
      ['a3', 'a1'],
    ],
  },
  // Vesper: an elegant vampire skirmisher. Pokes with bat volleys, bites in close to heal, takes to the air when hurt, cages a target in a bat vortex, and
  // unleashes Bat Tempest once the fight is on.
  'vesper-ai': {
    style:
      'Vampire skirmisher: bat volleys from range, a close bite that heals, a fast bat flight to escape or heal, a vortex to cage, a dash into claws.',
    preferredRangeM: [2, 5],
    movement: 'kite',
    meleeBias: 0.5,
    heavyBias: 0.2,
    defence: 'dodge',
    retreatBelowHp: 0.25,
    hitAndRunS: 1.0,
    tactics: {
      a1: { role: 'poke', minM: 2.5, maxM: 10, weight: 1.1 },
      a2: { role: 'burst', minM: 0, maxM: 1.7, weight: 1.3 },
      a3: { role: 'escape', minM: 0, maxM: 5, weight: 0.8, when: { selfHpBelow: 0.65 } },
      a4: { role: 'control', minM: 1.5, maxM: 6, weight: 1 },
      ult: { role: 'burst', minM: 0, maxM: 6, weight: 1.2 },
    },
    combos: [
      ['a4', 'a2'],
      ['a1', 'a2'],
    ],
  },
  // Rawa: a patient swamp Silat fighter. Hauls himself onto the target on his chain, spins close, snares the legs and drags in for a knee, pools poison, steps in low, and roots the whole ring with his ultimate.
  'rawa-ai': {
    style:
      'Swamp Silat fighter: swings the chained sabit and leaps onto the target, whirls close, snares and knees, pools poison, and roots the ring.',
    preferredRangeM: [1.6, 4],
    movement: 'kite',
    meleeBias: 0.55,
    heavyBias: 0.25,
    defence: 'dodge',
    retreatBelowHp: 0.2,
    hitAndRunS: 0.8,
    tactics: {
      a1: { role: 'gapClose', minM: 2.5, maxM: 7, weight: 1.1 },
      a2: { role: 'burst', minM: 0, maxM: 2.4, weight: 1.2 },
      a3: { role: 'control', minM: 2, maxM: 6.5, weight: 1 },
      a4: { role: 'zone', minM: 2, maxM: 6.5, weight: 0.9 },
      ult: { role: 'burst', minM: 0, maxM: 4.5, weight: 1.1 },
    },
    combos: [
      ['a3', 'a2'],
      ['a4', 'a1'],
    ],
  },
  // Voltar: a lightning skirmisher. Flashes in and out, zaps from range, rushes close, dodges reactively, and opens Overdrive once the fight is on.
  'voltar-ai': {
    style: 'Lightning skirmisher: flashes through the target, zaps to stun, rushes close, bursts away from blows.',
    preferredRangeM: [1.8, 4],
    movement: 'kite',
    meleeBias: 0.55,
    heavyBias: 0.2,
    defence: 'dodge',
    retreatBelowHp: 0.2,
    hitAndRunS: 0.9,
    tactics: {
      a1: { role: 'gapClose', minM: 2, maxM: 7, weight: 1.2 },
      a2: { role: 'control', minM: 2, maxM: 7.5, weight: 1.1 },
      a3: { role: 'burst', minM: 0, maxM: 2.5, weight: 1.3 },
      a4: { role: 'escape', minM: 0, maxM: 3, weight: 0.8, when: { selfHpBelow: 0.7 } },
      ult: { role: 'buff', minM: 0, maxM: 7, weight: 1.1, when: { selfHpBelow: 0.95 } },
    },
    combos: [
      ['a2', 'a3'],
      ['a1', 'a3'],
    ],
  },
  // Reson: a sonic skirmisher. Opens with booms from range, dashes in and out, punches when close, shields when hurt.
  'reson-ai': {
    style: 'Sonic skirmisher: screams to pin the target, breaks its defence, punches close, shields when hurt.',
    preferredRangeM: [2.5, 5],
    movement: 'kite',
    meleeBias: 0.45,
    heavyBias: 0.3,
    defence: 'dodge',
    retreatBelowHp: 0.25,
    hitAndRunS: 1.2,
    tactics: {
      a1: { role: 'control', minM: 2, maxM: 6.5, weight: 1.1 },
      a2: { role: 'burst', minM: 0, maxM: 2, weight: 1.2 },
      a3: { role: 'buff', minM: 0, maxM: 6, weight: 0.9, when: { selfHpBelow: 0.7 } },
      a4: { role: 'curse', minM: 2, maxM: 7, weight: 1.1 },
      ult: { role: 'burst', minM: 0, maxM: 5, weight: 1.3 },
    },
    combos: [['a4', 'a2']],
  },
  // Chronos: a slippery duellist. Slows the target, hits with echoes, rewinds out of trouble, hastes to close in or flee.
  'chronos-ai': {
    style: 'Time duellist: snares the target, slashes, ages and stops time; rewinds after a trade of blows.',
    preferredRangeM: [2, 4.5],
    movement: 'circle',
    meleeBias: 0.5,
    heavyBias: 0.25,
    defence: 'dodge',
    retreatBelowHp: 0.3,
    hitAndRunS: 1,
    tactics: {
      a1: { role: 'burst', minM: 0, maxM: 2, weight: 1.2 },
      a2: { role: 'zone', minM: 1.5, maxM: 6, weight: 1.1 },
      a3: { role: 'poke', minM: 2, maxM: 8, weight: 1.2 },
      a4: { role: 'gapClose', minM: 2.5, maxM: 6, weight: 1.0 },
      // CH2: Time Stop pays only if he can chain blows into a frozen foe, so he casts it in melee reach.
      ult: { role: 'burst', minM: 0, maxM: 2.6, weight: 1.6 },
    },
    combos: [['a2', 'a1']],
  },
  // Prismor: a crystal specialist. Arms himself first, slides in, traps legs and splits the ground under a pinned foe, fans shards from range.
  'prismor-ai': {
    style:
      'Street fighter with a grown armoury: grows dual swords, slides in, raises a crystal wall for cover, splits the ground under them, shards from range; in Sovereign it chooses between the quick dual swords and the heavy longsword by range, the foe health and openings.',
    preferredRangeM: [1.4, 3.4],
    movement: 'direct',
    meleeBias: 0.55,
    heavyBias: 0.3,
    defence: 'block',
    retreatBelowHp: 0,
    hitAndRunS: 0,
    tactics: {
      a1: { role: 'buff', minM: 0, maxM: 5, weight: 1.3 },
      a2: { role: 'gapClose', minM: 2.5, maxM: 7.5, weight: 1.1 },
      a3: { role: 'poke', minM: 2.5, maxM: 8, weight: 1.1 },
      a4: { role: 'zone', minM: 3, maxM: 9, weight: 1.1 }, // Crystal Wall: cover against a ranged exchange, or to wall a rushing foe off
      ult: { role: 'buff', minM: 0, maxM: 6, weight: 1.2 },
    },
    combos: [],
  },
  // Titan: an aggressive brute. Walks straight in, blocks rather than dodges, charges anyone who
  // keeps away, smashes, grabs and slams; Rampage Mode early in the fight or when hurt.
  'rampage-ai': {
    style:
      'Judo fighter: straight in to take a grip, charges at range, throws and slams, breaks balance, shrugs off hits.',
    preferredRangeM: [0, 1.3],
    movement: 'direct',
    meleeBias: 0.95,
    heavyBias: 0.6,
    defence: 'block',
    retreatBelowHp: 0,
    hitAndRunS: 0,
    tactics: {
      a1: { role: 'burst', minM: 0, maxM: 2.6, weight: 1 },
      a2: { role: 'gapClose', minM: 3, maxM: 9, weight: 1.4 },
      a3: { role: 'burst', minM: 0, maxM: 1.9, weight: 1.3 },
      a4: { role: 'control', minM: 0, maxM: 1.8, weight: 1.6 },
      ult: { role: 'buff', minM: 0, maxM: 6, weight: 1.2, when: { selfHpBelow: 0.8 } },
    },
    combos: [
      ['a2', 'a3'],
      ['a4', 'a1'],
      ['ult', 'a2'],
    ],
  },
  // Goliath: a counter-punching heavyweight. Walks forward at his own pace, invites blows (Hit Me If You Dare, the catch), smashes anything that
  // rushes him, plants himself against knockdowns, and winds up the Wrecking Fist when the enemy is in his face. The ultimate when hurt or close.
  'goliath-ai': {
    style: 'Counter-puncher: lets the enemy swing first, catches, soaks and returns, smashes rushers, refuses to fall.',
    preferredRangeM: [0, 1.5],
    movement: 'direct',
    meleeBias: 0.85,
    heavyBias: 0.5,
    defence: 'block',
    retreatBelowHp: 0,
    hitAndRunS: 0,
    tactics: {
      a1: { role: 'burst', minM: 0, maxM: 1.8, weight: 1.3 },
      a2: { role: 'buff', minM: 0, maxM: 2.4, weight: 1 },
      a3: { role: 'buff', minM: 0, maxM: 4, weight: 0.9 },
      a4: { role: 'control', minM: 0, maxM: 2.4, weight: 1.6 },
      ult: { role: 'buff', minM: 0, maxM: 2.4, weight: 1.2, when: { selfHpBelow: 0.85 } },
    },
    combos: [
      ['a3', 'a4'],
      ['a2', 'a4'],
      ['ult', 'a4'],
    ],
  },
  // Gutrot: the slowest fighter in the roster. He cannot chase, so he sends the dead ahead (pouncer), braces to spit acid at whoever hits him, bursts when crowded, grabs whoever reaches him and calls
  // the swarm when hurt.
  'gutrot-ai': {
    style:
      'Slow bruiser: sends minions first, braces to spit acid back at attackers, swells and bursts when enemies crowd him, grabs and bites whoever reaches him, swarms the arena when hurt.',
    preferredRangeM: [0, 2],
    movement: 'direct',
    meleeBias: 0.6,
    heavyBias: 0.3,
    defence: 'block',
    retreatBelowHp: 0,
    hitAndRunS: 0,
    tactics: {
      a1: { role: 'summon', minM: 2, maxM: 10, weight: 1.5 },
      a2: { role: 'buff', minM: 0, maxM: 6, weight: 1.2 },
      a3: { role: 'burst', minM: 0, maxM: 3.5, weight: 2 },
      a4: { role: 'control', minM: 0, maxM: 2, weight: 1.8 },
      ult: { role: 'summon', minM: 0, maxM: 20, weight: 1.1, when: { selfHpBelow: 0.9 } },
    },
    combos: [
      ['a4', 'a3'],
      ['a1', 'a2'],
    ],
  },
  // Crazella: a medium cheerleader who closes in. She marks a target with a heart, powers up, cartwheels in on her heels, then swings the bat for the kill.
  'crazella-ai': {
    style:
      'Jealous brawler: tags a target with a clinging heart, rages, cartwheels in with Showstopper and finishes with the bat; throws the handbag from range.',
    preferredRangeM: [1.5, 5],
    movement: 'direct',
    meleeBias: 0.6,
    heavyBias: 0.3,
    defence: 'dodge',
    retreatBelowHp: 0,
    hitAndRunS: 0,
    tactics: {
      a1: { role: 'burst', minM: 0, maxM: 2.6, weight: 1.6 },
      a2: { role: 'poke', minM: 2.5, maxM: 11, weight: 1.5 },
      a3: { role: 'buff', minM: 0, maxM: 99, weight: 1.2 },
      a4: { role: 'burst', minM: 1.5, maxM: 5, weight: 1.5 },
      ult: { role: 'summon', minM: 0, maxM: 99, weight: 1.1, when: { selfHpBelow: 0.9 } },
    },
    combos: [
      ['a4', 'a1'],
      ['a3', 'a2'],
    ],
  },
  // Aquaris: a fluid water martial artist. Surfs round the foe and dashes through, cannons and orbs from range, wards shots with the vortex and throws pillars at close quarters.
  'aquaris-ai': {
    style:
      'Fluid duellist: curves round the foe on a surf and dashes in, pours the cannon and lobs orbs from range, raises the vortex against shots and throws pillars to launch.',
    preferredRangeM: [2, 6],
    movement: 'direct',
    meleeBias: 0.5,
    heavyBias: 0.3,
    defence: 'dodge',
    retreatBelowHp: 0,
    hitAndRunS: 0,
    tactics: {
      a1: { role: 'burst', minM: 2, maxM: 10, weight: 1.5 },
      a2: { role: 'poke', minM: 2.5, maxM: 7, weight: 1.3 },
      a3: { role: 'buff', minM: 3, maxM: 99, weight: 1.1, when: { targetAttacking: true } },
      a4: { role: 'burst', minM: 2, maxM: 9, weight: 1.5 },
      ult: { role: 'burst', minM: 2, maxM: 12, weight: 1.1, when: { selfHpBelow: 0.9 } },
    },
    combos: [
      ['a4', 'a1'],
      ['a2', 'a1'],
    ],
  },
  // The Sorcerer: keeps a room's length away, pokes with Arcane Bolt, charges only when there is time, and saves the ultimate for a foe that is not on top of him.
  'sorcerer-ai': {
    style: 'Ranged spellcaster: keeps his distance, picks the spell that fits the range and gives ground when pressed.',
    preferredRangeM: [5, 8.5],
    movement: 'kite',
    meleeBias: 0.08,
    heavyBias: 0.5,
    defence: 'dodge',
    retreatBelowHp: 0.5,
    hitAndRunS: 1,
    tactics: {
      a1: { role: 'poke', minM: 2.5, maxM: 11, weight: 1.5 },
      a2: { role: 'poke', minM: 2.5, maxM: 8, weight: 1.3 },
      a3: { role: 'burst', minM: 5, maxM: 10, weight: 1.3 },
      a4: { role: 'poke', minM: 2, maxM: 7.5, weight: 1.2 },
      ult: { role: 'burst', minM: 4.5, maxM: 11, weight: 1.6 },
    },
    combos: [
      ['a1', 'a2'],
      ['a2', 'a4'],
    ],
  },
  // Mimic: a frail old man who keeps away and changes into the animal that suits the range; each animal then fights in its own way.
  'mimic-ai': {
    style:
      'Shapeshifter: keeps off while he is an old man, picks the animal that suits the range, and fights as that animal would.',
    preferredRangeM: [4, 7],
    movement: 'kite',
    meleeBias: 0.15,
    heavyBias: 0.4,
    defence: 'dodge',
    retreatBelowHp: 0,
    hitAndRunS: 0,
    tactics: {
      a1: { role: 'buff', minM: 0, maxM: 7, weight: 1.4 },
      a2: { role: 'buff', minM: 2, maxM: 10, weight: 1.4 },
      a3: { role: 'buff', minM: 0, maxM: 4, weight: 1.3 },
      a4: { role: 'buff', minM: 3, maxM: 12, weight: 1.2 },
      ult: { role: 'burst', minM: 0, maxM: 12, weight: 1.5 },
    },
    combos: [],
    forms: {
      // Close pressure and heavy blows; the leap for a foe who backs off.
      gorilla: {
        preferredRangeM: [0.8, 2.2],
        movement: 'direct',
        meleeBias: 0.85,
        heavyBias: 0.6,
        defence: 'mixed',
        retreatBelowHp: 0,
        hitAndRunS: 0,
        tactics: {
          a1: { role: 'burst', minM: 0, maxM: 2.5, weight: 1.3 },
          a2: { role: 'gapClose', minM: 2.4, maxM: 6.2, weight: 1.5 },
          a3: { role: 'burst', minM: 0.4, maxM: 2.4, weight: 1.4 },
        },
        combos: [
          ['a1', 'a3'],
          ['a2', 'a1'],
        ],
      },
      // In on a curve, tear, and out again.
      panther: {
        preferredRangeM: [1.2, 3.6],
        weave: 0.9,
        movement: 'circle',
        meleeBias: 0.7,
        heavyBias: 0.15,
        defence: 'dodge',
        retreatBelowHp: 0.25,
        hitAndRunS: 0.8,
        tactics: {
          a1: { role: 'gapClose', minM: 2, maxM: 6.5, weight: 1.4 },
          a2: { role: 'burst', minM: 0, maxM: 1.9, weight: 1.5 },
          a3: { role: 'gapClose', minM: 1.8, maxM: 5.2, weight: 1.3 },
        },
        combos: [
          ['a1', 'a2'],
          ['a3', 'a2'],
        ],
      },
      // Slow, so it waits for whoever comes near and does not let go of them.
      crocodile: {
        preferredRangeM: [0.8, 2.4],
        movement: 'stalk',
        meleeBias: 0.8,
        heavyBias: 0.55,
        defence: 'block',
        retreatBelowHp: 0,
        hitAndRunS: 0,
        tactics: {
          a1: { role: 'burst', minM: 0, maxM: 2.8, weight: 1.5 },
          a2: { role: 'burst', minM: 0, maxM: 2.4, weight: 1.1 },
          a3: { role: 'gapClose', minM: 2.2, maxM: 5.6, weight: 1.4 },
        },
        combos: [['a3', 'a1']],
      },
      // Never where the blow falls: swoops through, wheels away, and blows back whoever gets close.
      eagle: {
        preferredRangeM: [3.2, 6],
        weave: 0.8,
        movement: 'circle',
        meleeBias: 0.35,
        heavyBias: 0.1,
        defence: 'dodge',
        retreatBelowHp: 0.4,
        hitAndRunS: 1.4,
        tactics: {
          a1: { role: 'escape', minM: 0, maxM: 3, weight: 1.2 },
          a2: { role: 'gapClose', minM: 2.4, maxM: 7.4, weight: 1.5 },
          a3: { role: 'gapClose', minM: 1, maxM: 6.4, weight: 1.3 },
        },
        combos: [['a1', 'a2']],
      },
      // Straight in, through everything.
      bear: {
        preferredRangeM: [0.8, 2.2],
        movement: 'direct',
        meleeBias: 0.85,
        heavyBias: 0.7,
        defence: 'block',
        retreatBelowHp: 0,
        hitAndRunS: 0,
        tactics: {
          a1: { role: 'burst', minM: 0, maxM: 2.5, weight: 1.4 },
          a2: { role: 'gapClose', minM: 2.6, maxM: 7, weight: 1.5 },
          a3: { role: 'burst', minM: 0, maxM: 2.5, weight: 1.2 },
        },
        combos: [
          ['a2', 'a1'],
          ['a1', 'a3'],
        ],
      },
    },
  },
  // Dr. Pulse (puncture): a weakening specialist. He interrupts from range with Nerve Pin, puts Dead Arm on a foe that does not yet carry it, saves Nerve Lock
  // for a dash that can arrive and a foe not already locked, and stays on a locked foe; he comes in on a curve and dodges rather than trades.
  'puncture-ai': {
    style:
      'Agile weakening specialist: comes in on a curve, interrupts from range, slows cooldowns with Dead Arm, locks abilities with Nerve Lock and presses the opening.',
    preferredRangeM: [1.2, 4],
    weave: 0.9,
    pressWeakened: true,
    movement: 'direct',
    meleeBias: 0.65,
    heavyBias: 0.2,
    defence: 'dodge',
    retreatBelowHp: 0,
    hitAndRunS: 0.5,
    tactics: {
      a1: { role: 'poke', minM: 2.5, maxM: 9, weight: 1.4 },
      a2: { role: 'burst', minM: 0.6, maxM: 2.8, weight: 1.3, untaxedBoost: 2.5 },
      a3: { role: 'gapClose', minM: 1, maxM: 3.6, weight: 1.5, when: { targetLocked: false } },
      a4: { role: 'buff', minM: 0, maxM: 6, weight: 1.1 },
      // Puncture Point: thrown only from where the lunge arrives, and not at a foe whose abilities are already locked.
      ult: { role: 'burst', minM: 1, maxM: 4.4, weight: 1.8, when: { targetLocked: false } },
    },
    combos: [
      ['a1', 'a3'],
      ['a3', 'a2'],
      ['a2', 'ult'],
    ],
  },
  'riftwalker-ai': {
    controller: 'portal',
    style:
      'Portal fighter: drops and ambushes from middle range, kicks whoever closes in through a door, turns shots back, and rains blows from afar when the ultimate is ready.',
    preferredRangeM: [2.5, 6],
    movement: 'direct',
    meleeBias: 0.45,
    heavyBias: 0.3,
    defence: 'block',
    retreatBelowHp: 0,
    hitAndRunS: 0,
    tactics: {
      a1: { role: 'control', minM: 2, maxM: 8, weight: 1.4 },
      a2: { role: 'escape', minM: 0, maxM: 9, weight: 0.8 },
      a3: { role: 'burst', minM: 2, maxM: 8, weight: 1.5 },
      a4: { role: 'burst', minM: 0, maxM: 1.7, weight: 1.6 },
      ult: { role: 'burst', minM: 4, maxM: 11, weight: 1.4 },
    },
    combos: [
      ['a2', 'a3'],
      ['a4', 'a1'],
    ],
  },
  // Zanei: takes sight away, is somewhere else when the answer comes, and hits while the foe is lost.
  'zanei-ai': {
    style:
      'Deceiver: goes through his opponent to blind them, leaves a husk where a blow is coming, sends clones round both sides and only trades punches with someone who cannot see.',
    preferredRangeM: [1.1, 4.5],
    weave: 1.1,
    movement: 'stalk',
    meleeBias: 0.55,
    heavyBias: 0.2,
    defence: 'dodge',
    retreatBelowHp: 0.2,
    hitAndRunS: 0.7,
    tactics: {
      a1: { role: 'gapClose', minM: 1.5, maxM: 7, weight: 1.4 },
      a2: { role: 'burst', minM: 1.5, maxM: 8, weight: 1.6 },
      a3: { role: 'escape', minM: 0, maxM: 2.6, weight: 1.3 },
      a4: { role: 'poke', minM: 2.5, maxM: 10, weight: 1.4 },
      ult: { role: 'buff', minM: 0, maxM: 9, weight: 1.5 },
    },
    combos: [
      ['a1', 'a2'],
      ['a3', 'a4'],
      ['ult', 'a2'],
    ],
  },
  'kahrok-ai': {
    style:
      'Patient hunter: softens a target at range with the boomerang and the spear, nets its legs when it closes in, and finishes with the club; calls the Ancients when the target is hurt.',
    preferredRangeM: [1.6, 6],
    movement: 'direct',
    meleeBias: 0.55,
    heavyBias: 0.3,
    defence: 'block',
    retreatBelowHp: 0,
    hitAndRunS: 0,
    tactics: {
      a1: { role: 'poke', minM: 2.5, maxM: 8, weight: 1.4 },
      a2: { role: 'control', minM: 1.5, maxM: 6, weight: 1.2 },
      a3: { role: 'poke', minM: 5, maxM: 13, weight: 1.5 },
      a4: { role: 'burst', minM: 0, maxM: 2.2, weight: 1.6 },
      ult: { role: 'burst', minM: 3, maxM: 11, weight: 1.2, when: { targetHpBelow: 0.75 } },
    },
    combos: [
      ['a2', 'a4'],
      ['a1', 'a3'],
    ],
  },
  // Brock: a medium earthbender who controls the ground. He walls the enemy off, snipes with cannon rocks, stamps a line of slabs at range, cracks the floor for
  // the spikes, snares whoever stands still and quakes the arena when hurt.
  'quarrion-ai': {
    style:
      'Ground controller: raises a wall to cover, fires cannon rocks and a slab line from range, raises the seismic spikes under where the enemy is going, snares and quakes when hurt.',
    preferredRangeM: [3.5, 7],
    movement: 'direct',
    meleeBias: 0.4,
    heavyBias: 0.3,
    defence: 'block',
    retreatBelowHp: 0,
    hitAndRunS: 0,
    tactics: {
      a1: { role: 'zone', minM: 2, maxM: 6, weight: 1.1 },
      a2: { role: 'poke', minM: 3, maxM: 13, weight: 1.5 },
      a3: { role: 'burst', minM: 3, maxM: 9, weight: 1.3 },
      a4: { role: 'burst', minM: 2, maxM: 8, weight: 1.6 },
      ult: { role: 'burst', minM: 0, maxM: 8, weight: 1.1, when: { selfHpBelow: 0.9 } },
    },
    combos: [
      ['a1', 'a2'],
      ['a3', 'a4'],
    ],
  },
  // Necromancer: a ranged curse mage. Keeps his distance, curses first, then drains and erupts on
  // a cursed target; drags runners in with chains only to erupt on them; raises the dead when the
  // fight drags on. Backs away from anyone who rushes him.
  'necro-ai': {
    style: 'Ranged curse mage: keeps away, curses first, drains and erupts on the cursed, raises the dead.',
    preferredRangeM: [4.5, 7.5],
    movement: 'kite',
    meleeBias: 0.15,
    heavyBias: 0.3,
    defence: 'dodge',
    retreatBelowHp: 0.5,
    hitAndRunS: 1.6,
    tactics: {
      a3: { role: 'curse', minM: 2, maxM: 10, weight: 1.6, when: { targetCursed: false } },
      a1: { role: 'poke', minM: 2, maxM: 10, weight: 1.1 },
      a2: { role: 'zone', minM: 1.5, maxM: 9, weight: 1.2, when: { targetCursed: true } },
      a4: { role: 'summon', minM: 0, maxM: 10, weight: 0.9 },
      ult: { role: 'summon', minM: 0, maxM: 10, weight: 1, when: { selfHpBelow: 0.9 } },
    },
    combos: [
      ['a3', 'a2'],
      ['a4', 'a2'],
      ['a3', 'a1'],
    ],
  },
  // The Spiritual Monk: fights at the edge of reach on his own feet, throws back whoever gets in with palm and ring, and steps in with his claws while his
  // guardian holds them. His Monkey King comes the moment he can be called; from inside the bubble the monk helps with whatever he has.
  'spiritualmonk-ai': {
    style:
      'Spirit caller: throws back whoever comes close, strikes with his claws behind his guardian, and calls the Monkey King as soon as he can.',
    preferredRangeM: [1.2, 4.5],
    movement: 'circle',
    meleeBias: 0.55,
    heavyBias: 0.35,
    defence: 'dodge',
    retreatBelowHp: 0.4,
    hitAndRunS: 0.8,
    tactics: {
      a1: { role: 'control', minM: 0, maxM: 3, weight: 1.5 },
      a2: { role: 'zone', minM: 1, maxM: 6.5, weight: 1.4 },
      a3: { role: 'summon', minM: 0, maxM: 9, weight: 1.4 },
      a4: { role: 'buff', minM: 0, maxM: 6, weight: 1.1, when: { summonHpBelow: 0.75 } },
      ult: { role: 'summon', minM: 0, maxM: 14, weight: 2 },
    },
    combos: [
      ['a1', 'a2'],
      ['a3', 'a2'],
    ],
  },
  // Hexon: a brute who walks the enemy down. Hooks or binds it first, then works it over at arm's length.
  'wraithwitch-ai': {
    style: 'Chain brute: presses in, hooks or binds the enemy, then breaks it with fists, boots and reaper chains.',
    preferredRangeM: [0.9, 2],
    movement: 'direct',
    meleeBias: 0.8,
    heavyBias: 0.4,
    defence: 'block',
    retreatBelowHp: 0.15,
    hitAndRunS: 0,
    tactics: {
      a2: { role: 'gapClose', minM: 2.5, maxM: 8.5, weight: 1.4 },
      a1: { role: 'burst', minM: 0, maxM: 5.5, weight: 1.3 },
      a3: { role: 'control', minM: 2, maxM: 8.5, weight: 1.1 },
      a4: { role: 'buff', minM: 0, maxM: 4, weight: 1.1 },
      ult: { role: 'burst', minM: 0, maxM: 5, weight: 1.5 },
    },
    combos: [
      ['a2', 'a1'],
      ['a3', 'a4'],
      ['a4', 'a2'],
    ],
  },
  // Shroud: an evasive assassin. Stalks just out of reach, appears behind his prey or lunges
  // through it, rips in with the flurry and slips away before the counter; vanishes when cornered.
  'shroud-ai': {
    style: 'Evasive assassin: stalks out of reach, ambushes from behind, stabs and springs away bleeding his prey.',
    preferredRangeM: [2.5, 4.5],
    movement: 'stalk',
    meleeBias: 0.7,
    heavyBias: 0.35,
    defence: 'dodge',
    retreatBelowHp: 0.35,
    hitAndRunS: 1.4,
    tactics: {
      a3: { role: 'ambush', minM: 2.5, maxM: 9, weight: 1.4 },
      a2: { role: 'gapClose', minM: 2, maxM: 6, weight: 1.1 },
      a4: { role: 'burst', minM: 0, maxM: 1.8, weight: 1.3 },
      a1: { role: 'burst', minM: 0, maxM: 5, weight: 1.2 },
      ult: { role: 'buff', minM: 0, maxM: 5, weight: 1.1 },
    },
    combos: [
      ['a3', 'a4'],
      ['a2', 'a4'],
      ['ult', 'a3'],
    ],
  },
};

/**
 * A plain design for fighters without their own (the base stickman): melee first, abilities in
 * their ranges. Playable fighters are never allowed to fall back to it (tested).
 */
export const GENERIC_DESIGN: BrainDesign = {
  style: 'Generic: closes in and fights, using abilities when they fit.',
  preferredRangeM: [0.8, 1.3],
  movement: 'circle',
  meleeBias: 0.8,
  heavyBias: 0.35,
  defence: 'mixed',
  retreatBelowHp: 0,
  hitAndRunS: 0,
  tactics: {
    a1: { role: 'poke', minM: 0, maxM: 8, weight: 1 },
    a2: { role: 'poke', minM: 0, maxM: 8, weight: 1 },
    a3: { role: 'poke', minM: 0, maxM: 8, weight: 1 },
    a4: { role: 'poke', minM: 0, maxM: 8, weight: 1 },
    ult: { role: 'burst', minM: 0, maxM: 8, weight: 1 },
  },
  combos: [],
};

/**
 * How the AI uses the fifth abilities (master plan B13) when one is equipped in place of the usual
 * ability in its slot, keyed by ability id. Anything not listed keeps its slot's tactic.
 */
export const ALTERNATE_TACTICS: Readonly<Record<string, AbilityTactic>> = {
  // Quickdraw Execution: finish a hurt target in range. Gravehook Launch: leap over distance onto a target in the open.
  // Empat Tetak: a close-in run of four bleeding swipes, best from middle range.
  // Half Dead: throw the torso at a target at middle range; it crawls on if it misses.
  // Hexbound Pursuit: close a long gap along the chain.
  hexboundPursuit: { role: 'gapClose', minM: 2.5, maxM: 9.5, weight: 1.2 },
  // Riftwalker's mirror: held up when the opponent is far enough off to be shooting.
  dimensionalReflect: { role: 'control', minM: 3, maxM: 12, weight: 0.9 },
  // Spirit Command: only worth it with a spirit standing to be spurred on.
  // Zanei: darkness over a foe worth standing in it with, storms across the way in, a decoy to be hit, spikes under whoever keeps still.
  shadowZone: { role: 'control', minM: 0, maxM: 7, weight: 1.2 },
  shadowStorm: { role: 'zone', minM: 2, maxM: 9, weight: 1.2 },
  shadowStepFeint: { role: 'control', minM: 2, maxM: 8, weight: 1.2 },
  shadowImpale: { role: 'burst', minM: 1.5, maxM: 8.5, weight: 1.4 },
  spiritCommand: { role: 'buff', minM: 0, maxM: 12, weight: 1.3, when: { summonHpBelow: 1.01 } },
  tribalSpearWarriors: { role: 'summon', minM: 0, maxM: 10, weight: 1.1 },
  halfDead: { role: 'burst', minM: 2, maxM: 7, weight: 1 },
  empatTetak: { role: 'gapClose', minM: 1.5, maxM: 5, weight: 1.1 },
  // Bloodfang Rend: a short dash into four claws, only worth it when the target is close but not already in reach.
  bloodfangRend: { role: 'gapClose', minM: 1.5, maxM: 5, weight: 1.1 },
  quickdrawExecution: { role: 'burst', minM: 1.5, maxM: 6.5, weight: 1.2 }, // mid to close range only
  crescentExecution: { role: 'burst', minM: 0, maxM: 2.6, weight: 1.3 },
  // Thunder Circuit: a three-second charge is only worth it against a target that is stunned, bound or far enough to be out of reach of a punish.
  thunderCircuit: { role: 'control', minM: 3, maxM: 7.5, weight: 1, when: { targetHelpless: true } },
  // Quake Barrage: a punching barrage on anyone in reach.
  quakeBarrage: { role: 'burst', minM: 0, maxM: 1.8, weight: 1.3 },
  // Lucky Hat: a gamble worth taking at any range, a little more readily once a fight is under way.
  luckyHat: { role: 'buff', minM: 0, maxM: 9, weight: 1, when: { selfHpBelow: 0.95 } },
  // Ink Spear: a transformation to use when the target is within a spear's reach of closing in.
  inkSpear: { role: 'buff', minM: 0, maxM: 5, weight: 1.1 },
  // Eruption: a leap onto a hurt or helpless target at mid range.
  eruption: { role: 'burst', minM: 1.5, maxM: 6, weight: 1, when: { targetHpBelow: 0.7 } },
  // Wrecking Fist: a long, dodgeable windup, so only worth it on a target that is close and not already moving away.
  wreckingFist: { role: 'burst', minM: 0, maxM: 2.4, weight: 1.2 },
  // Bastion Anchor: brace when hurt and someone is on top of him.
  bastionAnchor: { role: 'buff', minM: 0, maxM: 2.4, weight: 1.2, when: { selfHpBelow: 0.7 } },
  // Soul Tether: reel in and drain a target that is too close or runs.
  soulTether: { role: 'control', minM: 2, maxM: 9, weight: 1.1 },
  // Grenade: lob it at a target in mid range; the blast is wide, so it needs no precision.
  grenade: { role: 'burst', minM: 3, maxM: 7.5, weight: 1.2 },
  // Blinding Light: a flash at a foe in range, best when he is about to spend an ability or a full ultimate.
  blindingLight: { role: 'control', minM: 2, maxM: 8, weight: 1.1 },
  // Focus Stance: settle into the stance before a fight is joined.
  focusStance: { role: 'buff', minM: 0, maxM: 9, weight: 0.7 },
  // Age Acceleration: wear down a target in sight.
  ageAcceleration: { role: 'curse', minM: 1.5, maxM: 6, weight: 1.0 },
  // Crystal Groundstrike: four eruptions round a target in reach, best on one that cannot move.
  crystalGroundstrike: { role: 'burst', minM: 1.5, maxM: 5.5, weight: 1.2 },
  // Feedback Pulse: shoves crowders off and scrambles their steps.
  dissonance: { role: 'control', minM: 0, maxM: 3.2, weight: 1.1 },
  // Repulsion Blaster: three blasts at a foe in mid range; the last one knocks down.
  repulseBlaster: { role: 'poke', minM: 2.5, maxM: 9, weight: 1.2 },
  // Gravity Well: when several are close, drag them in together.
  gravityWell: { role: 'zone', minM: 1.5, maxM: 4, weight: 1.1 },
  // Death Mark: mark the prey from a distance and creep in; the AI holds its attacks until the stalk is charged.
  deathMark: { role: 'buff', minM: 3.5, maxM: 12, weight: 1.1 },
  // Boulder Snare: close the hands on a target within sight; the warning gives it time to leave, so it works best on one that stands still.
  boulderSnare: { role: 'control', minM: 2, maxM: 7, weight: 1.3 },
  // Flying Handbag: thrown from mid range, the bleed doing the rest.
  flyingHandbag: { role: 'poke', minM: 3, maxM: 11, weight: 1.3 },
  // Nerve Lock: close in and seal the target's strikes.
  needleFan: { role: 'poke', minM: 1.5, maxM: 8, weight: 1.3 },
  arcaneRift: { role: 'burst', minM: 3, maxM: 9, weight: 1.3 },
  bearForm: { role: 'buff', minM: 0, maxM: 6, weight: 1.4 },
  risingCurrents: { role: 'control', minM: 2, maxM: 9, weight: 1.3 },
};

const designCache = new Map<string, BrainDesign>();
const formCache = new WeakMap<BrainDesign, Map<BeastKind, BrainDesign>>();

/** The design as he fights in this animal's shape. The fourth button only changes him back, so it has no tactic of its own worth rolling for. */
export function asForm(design: BrainDesign, beast: BeastKind): BrainDesign {
  const form = design.forms?.[beast];
  if (!form) return design;
  let known = formCache.get(design);
  if (!known) {
    known = new Map();
    formCache.set(design, known);
  }
  let out = known.get(beast);
  if (!out) {
    const { style, tactics } = design;
    const leave: AbilityTactic = { role: 'escape', minM: 0, maxM: 30, weight: 3 };
    out = { ...form, style, tactics: { ...form.tactics, a4: leave, ult: tactics.ult } };
    known.set(beast, out);
  }
  return out;
}

const TACTIC_SLOTS = ['a1', 'a2', 'a3', 'a4', 'ult'] as const;

/**
 * The brain fields an admin may change (Phase 3, 06/12/2026) and their limits, by dotted path: how far it likes to stand, how much it fights hand to hand,
 * how it retreats and the range and appetite of each ability's tactic. Numbers only; the descriptive fields (style, movement kind, defence, roles) stay in code.
 */
export function brainLimit(path: string): readonly [number, number] | null {
  if (path === 'preferredRangeM.0' || path === 'preferredRangeM.1') return [0, 20];
  if (path === 'meleeBias' || path === 'heavyBias' || path === 'retreatBelowHp') return [0, 1];
  if (path === 'hitAndRunS') return [0, 5];
  const m = /^tactics\.(a1|a2|a3|a4|ult)\.(minM|maxM|weight)$/.exec(path);
  if (m) return m[2] === 'weight' ? [0, 3] : [0, 30];
  return null;
}

/** Every changeable brain path, in the order the admin screen lists them. */
export const BRAIN_PATHS: readonly string[] = [
  'preferredRangeM.0',
  'preferredRangeM.1',
  'meleeBias',
  'heavyBias',
  'retreatBelowHp',
  'hitAndRunS',
  ...TACTIC_SLOTS.flatMap((s) => [`tactics.${s}.minM`, `tactics.${s}.maxM`, `tactics.${s}.weight`]),
];

/** A copy of the design with the admin's brain changes laid on. A path that is not a brain field is ignored. */
export function applyBrainOverrides(
  design: BrainDesign,
  brain: Readonly<Record<string, number>> | undefined,
): BrainDesign {
  if (!brain) return design;
  const out = JSON.parse(JSON.stringify(design)) as BrainDesign & Record<string, unknown>;
  for (const [path, v] of Object.entries(brain)) {
    if (!brainLimit(path) || typeof v !== 'number' || !Number.isFinite(v)) continue;
    const keys = path.split('.');
    let at: Record<string, unknown> = out;
    for (const k of keys.slice(0, -1)) at = at[k] as Record<string, unknown>;
    at[keys[keys.length - 1]!] = v;
  }
  return out;
}

/**
 * The brain design for a fighter. With a kit, the tactics follow the abilities equipped in the
 * fight: a fifth ability brings its own tactic, and an ability moved to another button keeps the
 * tactic of the slot it started in (`homeSlot`). Results are cached per combination.
 */
export function brainDesignFor(
  aiProfileId: string,
  equipped?: Readonly<Record<AbilitySlot, { readonly id: string; readonly homeSlot?: AbilitySlot }>> | null,
  brain?: Readonly<Record<string, number>>,
): BrainDesign {
  let base = BRAIN_DESIGNS[aiProfileId] ?? GENERIC_DESIGN;
  if (brain && Object.keys(brain).length > 0) {
    const tuned = `${aiProfileId}|${JSON.stringify(brain)}`;
    let d = designCache.get(tuned);
    if (!d) {
      d = applyBrainOverrides(base, brain);
      designCache.set(tuned, d);
    }
    base = d;
  }
  if (!equipped) return base;
  const slots = Object.keys(base.tactics) as AbilitySlot[];
  const tacticFor = (slot: AbilitySlot): AbilityTactic => {
    const a = equipped[slot];
    return ALTERNATE_TACTICS[a.id] ?? base.tactics[a.homeSlot ?? slot];
  };
  const changed = slots.filter((slot) => tacticFor(slot) !== base.tactics[slot]);
  if (changed.length === 0) return base;
  const key = `${aiProfileId}|${JSON.stringify(brain ?? {})}:${changed.map((slot) => `${slot}=${equipped[slot].id}`).join(',')}`;
  let design = designCache.get(key);
  if (!design) {
    const tactics = { ...base.tactics };
    for (const slot of changed) tactics[slot] = tacticFor(slot);
    design = { ...base, tactics };
    designCache.set(key, design);
  }
  return design;
}
