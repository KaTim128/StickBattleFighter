import {
  type Behaviour,
  type CloudSettings,
  type CustomAbility,
  cleanCustomAbility,
  DEFAULT_ABILITY,
  type Effects,
  type Mechanics,
  type Shape,
  type SummonCharacter,
  type SummonSettings,
  type Timing,
} from '../custom-ability';
import type { StrikeEdit } from '../custom-animation';

/**
 * Ability recipes for the AI Stickman Generator (TD-251). Each recipe is a parameterised design for one real kind of mechanic (a bite that drains, a stunning
 * slam, a lingering cloud, a summon...), written as an ordinary Ability Studio ability, so it compiles to the shared combat engine and is tuned afterwards with
 * the same numbers. A recipe never invents a mechanic the engine lacks: every effect below is one the Studio already has.
 */
export type ArchetypeId =
  | 'bite'
  | 'claws'
  | 'lunge'
  | 'shot'
  | 'fan'
  | 'blast'
  | 'slam'
  | 'cloud'
  | 'summon'
  | 'regen'
  | 'armour'
  | 'rage'
  | 'vanish'
  | 'hook'
  | 'execute'
  | 'launch'
  | 'ultNova'
  | 'ultHorde'
  | 'ultAscend'
  | 'ultStorm'
  | 'ultPlague';

export interface RecipeContext {
  readonly id: string;
  readonly name: string;
  readonly colour: number;
  readonly minion: SummonCharacter;
  readonly sounds: readonly [string, string, string];
}

type MechPatch = { [K in keyof Mechanics]?: Partial<Mechanics[K]> };
interface Patch {
  timing?: Partial<Timing>;
  behaviour?: Partial<Behaviour>;
  mechanics?: MechPatch;
  summon?: Partial<SummonSettings>;
  cloud?: Partial<CloudSettings>;
  effects?: Partial<Effects>;
}

/** The default ability with one patch laid over it (every group merged field by field), cleaned so every number is in its legal range. */
function build(ctx: RecipeContext, shape: Shape, patch: Patch): CustomAbility {
  const d = DEFAULT_ABILITY;
  // Start with every effect off: a recipe switches on exactly the ones it lists.
  const merged: Record<string, unknown> = Object.fromEntries(
    Object.entries(d.mechanics).map(([k, v]) => [
      k,
      {
        ...v,
        on: false,
        ...(patch.mechanics?.[k as keyof Mechanics] ?? {}),
        ...(k in (patch.mechanics ?? {}) ? { on: true } : {}),
      },
    ]),
  );
  const made = cleanCustomAbility({
    ...d,
    id: ctx.id,
    name: ctx.name,
    label: ctx.name.slice(0, 8),
    status: 'ready',
    shape,
    timing: { ...d.timing, ...patch.timing },
    behaviour: { ...d.behaviour, ...patch.behaviour },
    mechanics: merged,
    summon: { ...d.summon, character: ctx.minion, ...patch.summon },
    cloud: { ...d.cloud, ...patch.cloud },
    conditions: d.conditions,
    effects: { ...d.effects, colour: ctx.colour, ...patch.effects },
    sounds: { cast: ctx.sounds[0], release: ctx.sounds[1], impact: ctx.sounds[2] },
    pose: poseFor(shape),
  });
  if (!made) throw new Error(`recipe for ${ctx.id} did not clean`);
  return made;
}

/** Two key poses per kind of ability: the body plays them through the same skeleton solver as every other fighter. */
export function poseFor(shape: Shape): StrikeEdit {
  switch (shape) {
    case 'strike':
      return {
        chamber: { lean: -14, armFront: { root: -70, bend: 110 }, armBack: { root: 20, bend: 40 } },
        strike: { lean: 20, armFront: { root: 5, bend: 0 }, armBack: { root: -30, bend: 70 } },
      };
    case 'dash':
      return {
        chamber: { lean: -18, legFront: { root: 40, bend: 50 }, armFront: { root: -40, bend: 80 } },
        strike: { lean: 32, legBack: { root: -50, bend: 10 }, armFront: { root: 10, bend: 0 } },
      };
    case 'buff':
      return {
        chamber: { lean: -6, armFront: { root: -150, bend: 20 }, armBack: { root: -150, bend: 20 } },
        strike: { lean: 4, armFront: { root: -170, bend: 0 }, armBack: { root: -170, bend: 0 } },
      };
    case 'nova':
    case 'cloud':
      return {
        chamber: { lean: -8, armFront: { root: -110, bend: 30 }, armBack: { root: -110, bend: 30 } },
        strike: { lean: 14, armFront: { root: -10, bend: 0 }, armBack: { root: -10, bend: 0 } },
      };
    case 'summon':
      return {
        chamber: { lean: -10, armFront: { root: -160, bend: 15 }, armBack: { root: -160, bend: 15 } },
        strike: { lean: 12, armFront: { root: -60, bend: 20 }, armBack: { root: -60, bend: 20 } },
      };
    default:
      return {
        chamber: { lean: -10, armFront: { root: -100, bend: 60 } },
        strike: { lean: 12, armFront: { root: -5, bend: 0 } },
      };
  }
}

const hit = (max: number, min: number, fullWithinM = 3): Partial<Mechanics['damage']> => ({
  on: true,
  max,
  min,
  fullWithinM,
});

export const RECIPES: Readonly<Record<ArchetypeId, (c: RecipeContext) => CustomAbility>> = {
  bite: (c) =>
    build(c, 'strike', {
      timing: { castS: 0.3, recoveryS: 0.35, cooldownS: 5, staminaCost: 15 },
      behaviour: { rangeM: 1.9, radiusM: 0.9 },
      mechanics: { damage: hit(36, 30), lifesteal: { pct: 40 }, dot: { kind: 'bleed', dps: 6, durationS: 3 } },
    }),
  claws: (c) =>
    build(c, 'strike', {
      timing: { castS: 0.25, recoveryS: 0.4, cooldownS: 7, staminaCost: 18 },
      behaviour: { rangeM: 2, radiusM: 1, repeatHits: 3, repeatGapS: 0.16 },
      mechanics: { damage: hit(14, 11), dot: { kind: 'bleed', dps: 4, durationS: 2 } },
    }),
  lunge: (c) =>
    build(c, 'dash', {
      timing: { castS: 0.3, recoveryS: 0.4, cooldownS: 8, staminaCost: 20 },
      behaviour: { rangeM: 6.5, radiusM: 0.9, speedMps: 22 },
      mechanics: { damage: hit(38, 28), knockdown: {} },
    }),
  shot: (c) =>
    build(c, 'projectile', {
      timing: { castS: 0.4, recoveryS: 0.3, cooldownS: 6, staminaCost: 18 },
      behaviour: { rangeM: 12, radiusM: 0.45, speedMps: 20 },
      mechanics: { damage: hit(46, 36), slow: { durationS: 2.5, factor: 0.6 } },
    }),
  fan: (c) =>
    build(c, 'projectile', {
      timing: { castS: 0.45, recoveryS: 0.35, cooldownS: 9, staminaCost: 22 },
      behaviour: { rangeM: 9, radiusM: 0.4, speedMps: 18, fanCount: 5, fanSpreadDeg: 50 },
      mechanics: { damage: hit(20, 15), knockback: { mps: 2 } },
    }),
  blast: (c) =>
    build(c, 'nova', {
      timing: { castS: 0.5, recoveryS: 0.5, cooldownS: 12, staminaCost: 28, telegraphS: 0.8 },
      behaviour: { rangeM: 8, radiusM: 3.4, atTarget: true },
      mechanics: { damage: hit(62, 42), knockback: { mps: 6 }, dot: { kind: 'burn', dps: 8, durationS: 3 } },
    }),
  slam: (c) =>
    build(c, 'nova', {
      timing: { castS: 0.6, recoveryS: 0.6, cooldownS: 13, staminaCost: 30, telegraphS: 0.7 },
      behaviour: { rangeM: 3, radiusM: 3.2 },
      mechanics: { damage: hit(58, 40), stun: { durationS: 1.2 }, furniture: { strength: 320, wallDamage: 0 } },
    }),
  cloud: (c) =>
    build(c, 'cloud', {
      timing: { castS: 0.5, recoveryS: 0.4, cooldownS: 14, staminaCost: 24 },
      behaviour: { rangeM: 7, radiusM: 3 },
      cloud: { lifeS: 8, chipDps: 9, speedFactor: 0.6, sightM: 1.6 },
    }),
  summon: (c) =>
    build(c, 'summon', {
      timing: { castS: 0.7, recoveryS: 0.5, cooldownS: 22, staminaCost: 30 },
      summon: { count: 3, lifeS: 14, maxAlive: 4, near: 'caster' },
    }),
  regen: (c) =>
    build(c, 'buff', {
      timing: { castS: 0.4, recoveryS: 0.3, cooldownS: 18, staminaCost: 20, activeS: 6 },
      mechanics: { heal: { perS: 9 } },
    }),
  armour: (c) =>
    build(c, 'buff', {
      timing: { castS: 0.4, recoveryS: 0.3, cooldownS: 16, staminaCost: 20, activeS: 6 },
      mechanics: { armour: { takenPct: 55 }, shield: { pctMaxHp: 15 } },
    }),
  rage: (c) =>
    build(c, 'buff', {
      timing: { castS: 0.35, recoveryS: 0.3, cooldownS: 18, staminaCost: 18, activeS: 6 },
      mechanics: { attackSpeed: { factor: 1.35 }, speedBoost: { factor: 1.2 } },
    }),
  vanish: (c) =>
    build(c, 'buff', {
      timing: { castS: 0.2, recoveryS: 0.2, cooldownS: 15, staminaCost: 16, activeS: 4 },
      mechanics: { speedBoost: { factor: 1.5 }, shield: { pctMaxHp: 20 } },
    }),
  hook: (c) =>
    build(c, 'projectile', {
      timing: { castS: 0.4, recoveryS: 0.4, cooldownS: 10, staminaCost: 20 },
      behaviour: { rangeM: 11, radiusM: 0.5, speedMps: 24 },
      mechanics: { damage: hit(26, 20), pull: { speedMps: 13, stopM: 1.3 } },
    }),
  execute: (c) =>
    build(c, 'strike', {
      timing: { castS: 0.45, recoveryS: 0.5, cooldownS: 12, staminaCost: 24 },
      behaviour: { rangeM: 2.1, radiusM: 1 },
      mechanics: { damage: hit(44, 36), execute: { belowHp: 0.3, bonusPct: 80 } },
    }),
  launch: (c) =>
    build(c, 'strike', {
      timing: { castS: 0.4, recoveryS: 0.5, cooldownS: 10, staminaCost: 22 },
      behaviour: { rangeM: 2.2, radiusM: 1.1 },
      mechanics: { damage: hit(30, 24), launch: { heightM: 1.6, airS: 0.8, fallDamage: 12 } },
    }),
  ultNova: (c) =>
    build(c, 'nova', {
      timing: { castS: 0.9, recoveryS: 0.8, cooldownS: 50, staminaCost: 0, telegraphS: 1.2 },
      behaviour: { rangeM: 9, radiusM: 5.8, atTarget: true },
      mechanics: {
        damage: hit(135, 90),
        knockback: { mps: 9 },
        stun: { durationS: 1.5 },
        furniture: { strength: 500 },
      },
      effects: { colour: c.colour, particles: 1, impactM: 3, shake: 0.7 },
    }),
  ultHorde: (c) =>
    build(c, 'summon', {
      timing: { castS: 1, recoveryS: 0.7, cooldownS: 55, staminaCost: 0 },
      summon: { count: 5, lifeS: 20, maxAlive: 6, near: 'caster' },
      effects: { colour: c.colour, particles: 1, impactM: 2, shake: 0.4 },
    }),
  ultAscend: (c) =>
    build(c, 'buff', {
      timing: { castS: 0.8, recoveryS: 0.6, cooldownS: 60, staminaCost: 0, activeS: 6 },
      mechanics: { invulnerable: {}, heal: { perS: 14 }, attackSpeed: { factor: 1.3 } },
      effects: { colour: c.colour, particles: 1, impactM: 2, shake: 0.4 },
    }),
  ultStorm: (c) =>
    build(c, 'projectile', {
      timing: { castS: 0.9, recoveryS: 0.7, cooldownS: 50, staminaCost: 0 },
      behaviour: { rangeM: 11, radiusM: 0.5, speedMps: 19, fanCount: 9, fanSpreadDeg: 150 },
      mechanics: { damage: hit(42, 30), knockback: { mps: 4 } },
      effects: { colour: c.colour, particles: 1, impactM: 2, shake: 0.5 },
    }),
  ultPlague: (c) =>
    build(c, 'cloud', {
      timing: { castS: 0.9, recoveryS: 0.7, cooldownS: 55, staminaCost: 0 },
      behaviour: { rangeM: 8, radiusM: 5.5 },
      cloud: { lifeS: 12, chipDps: 16, speedFactor: 0.5, sightM: 1.2 },
      effects: { colour: c.colour, particles: 1, impactM: 2.5, shake: 0.4 },
    }),
};

/** A short plain noun for each recipe, used to build ability names ("Grave" + "Bite"). */
export const NOUN: Readonly<Record<ArchetypeId, readonly string[]>> = {
  bite: ['Bite', 'Maw', 'Fangs', 'Gnaw'],
  claws: ['Claws', 'Rend', 'Flurry', 'Talons'],
  lunge: ['Lunge', 'Pounce', 'Charge', 'Rush'],
  shot: ['Bolt', 'Shot', 'Spit', 'Lance'],
  fan: ['Volley', 'Barrage', 'Scatter', 'Spray'],
  blast: ['Blast', 'Burst', 'Eruption', 'Detonation'],
  slam: ['Slam', 'Quake', 'Crush', 'Stomp'],
  cloud: ['Miasma', 'Fog', 'Haze', 'Cloud'],
  summon: ['Call', 'Summons', 'Rising', 'Legion'],
  regen: ['Mending', 'Recovery', 'Renewal', 'Surge'],
  armour: ['Guard', 'Hide', 'Bulwark', 'Plating'],
  rage: ['Fury', 'Frenzy', 'Bloodlust', 'Rage'],
  vanish: ['Veil', 'Dash', 'Blur', 'Slip'],
  hook: ['Hook', 'Grasp', 'Chain', 'Snare'],
  execute: ['Finisher', 'Execution', 'Reaping', 'Coup'],
  launch: ['Uppercut', 'Heave', 'Toss', 'Upheaval'],
  ultNova: ['Cataclysm', 'Apocalypse', 'Judgement', 'Ruin'],
  ultHorde: ['Horde', 'Uprising', 'Army', 'Swarm'],
  ultAscend: ['Ascension', 'Rebirth', 'Transcendence', 'Awakening'],
  ultStorm: ['Tempest', 'Barrage', 'Maelstrom', 'Deluge'],
  ultPlague: ['Plague', 'Pestilence', 'Blight', 'Contagion'],
};
