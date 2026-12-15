import type { AbilityDef, AbilityKit, AbilityPayload, Delivery, MagicLook } from '../abilities/ability-def';
import { ABILITY_KITS } from '../abilities/kits';
import type { PoseEdit, StrikeEdit } from './custom-animation';

/**
 * Ability Studio (owner, 10/12/2026): an admin builds an ability from nothing. The record below is a plain description (what it is, how long each phase takes,
 * which mechanics are on and what each does); `compileAbility` turns it into an ordinary `AbilityDef` that the one shared framework runs, so every setting
 * reaches real gameplay, the ability bar, the description and the AI with no second code path. Each mechanic is a small module (`MECHANICS`): a new
 * behaviour is a new module plus the one engine hook it needs, and nothing else in combat is rewritten. A custom ability is only ever held by the fighters
 * that equip it; the built-in kits are never touched.
 */

export const CUSTOM_ABILITY_PREFIX = 'cab-';
export const MAX_CUSTOM_ABILITIES = 40;
export const ABILITY_NAME_MAX = 24;
export const ABILITY_LABEL_MAX = 8;

/** What the ability physically is: the delivery the framework runs. */
export const SHAPES = ['strike', 'projectile', 'nova', 'dash', 'buff', 'summon', 'cloud'] as const;
export type Shape = (typeof SHAPES)[number];
export const SHAPE_LABEL: Readonly<Record<Shape, string>> = {
  strike: 'Close blow',
  projectile: 'Projectile',
  nova: 'Area burst',
  dash: 'Rush',
  buff: 'Self power-up',
  summon: 'Summon minions',
  cloud: 'Lingering cloud',
};

/** The minions an ability can raise (existing fighters that already run as summons: they fight on the caster's side with the shared combat engine). */
export const SUMMON_CHARACTERS = [
  ['zombie-walker', 'Shambling zombie'],
  ['zombie-runner', 'Fast zombie'],
  ['zombie-brute', 'Hulking zombie'],
  ['skeleton-warrior', 'Skeleton warrior'],
  ['skeleton-brute', 'Skeleton brute'],
] as const;
export type SummonCharacter = (typeof SUMMON_CHARACTERS)[number][0];

/** The mechanics an admin can switch on. Each has its own settings; none depends on another. */
export const MECHANIC_IDS = [
  'damage',
  'execute',
  'stun',
  'knockdown',
  'knockback',
  'launch',
  'pull',
  'immobilise',
  'dot',
  'slow',
  'lifesteal',
  'furniture',
  'heal',
  'armour',
  'shield',
  'invulnerable',
  'speedBoost',
  'attackSpeed',
] as const;
export type MechanicId = (typeof MECHANIC_IDS)[number];

const HIT_SHAPES: readonly Shape[] = ['strike', 'projectile', 'nova', 'dash'];
const APPLIES: Readonly<Record<MechanicId, readonly Shape[]>> = {
  damage: HIT_SHAPES,
  execute: HIT_SHAPES,
  stun: HIT_SHAPES,
  knockdown: HIT_SHAPES,
  knockback: HIT_SHAPES,
  launch: ['projectile'],
  pull: HIT_SHAPES,
  immobilise: HIT_SHAPES,
  dot: HIT_SHAPES,
  slow: HIT_SHAPES,
  lifesteal: HIT_SHAPES,
  furniture: HIT_SHAPES,
  heal: ['buff'],
  armour: ['buff'],
  shield: ['buff'],
  invulnerable: ['buff'],
  speedBoost: ['buff'],
  attackSpeed: ['buff'],
};
export const mechanicApplies = (m: MechanicId, shape: Shape): boolean => APPLIES[m].includes(shape);

export interface Timing {
  /** Wind-up before release, seconds (0.05 is instant, longer is a charge the hit can interrupt). */
  readonly castS: number;
  readonly recoveryS: number;
  readonly cooldownS: number;
  readonly staminaCost: number;
  /** How long a power-up lasts. */
  readonly activeS: number;
  /** A power-up with no timer of its own: it lasts until the caster lands a blow (capped at 60 s). */
  readonly untilHit: boolean;
  /** Area burst: seconds the warning ring shows before it erupts. */
  readonly telegraphS: number;
  /** A hit during the wind-up cancels it. */
  readonly interruptible: boolean;
}

export interface Behaviour {
  readonly rangeM: number;
  readonly radiusM: number;
  readonly speedMps: number;
  /** Extra blows after the first (close blow). */
  readonly repeatHits: number;
  readonly repeatGapS: number;
  /** Projectiles leaving at once, spread across `fanSpreadDeg`. */
  readonly fanCount: number;
  readonly fanSpreadDeg: number;
  /** Area burst erupts where the caster aims instead of around him. */
  readonly atTarget: boolean;
  /** How freely the caster moves while winding up (0 rooted, 1 full). */
  readonly moveFactor: number;
}

export interface Mechanics {
  readonly damage: { readonly on: boolean; readonly max: number; readonly min: number; readonly fullWithinM: number };
  readonly execute: { readonly on: boolean; readonly belowHp: number; readonly bonusPct: number };
  readonly stun: { readonly on: boolean; readonly durationS: number };
  readonly knockdown: { readonly on: boolean };
  readonly knockback: { readonly on: boolean; readonly mps: number };
  readonly launch: {
    readonly on: boolean;
    readonly heightM: number;
    readonly airS: number;
    readonly fallDamage: number;
  };
  readonly pull: { readonly on: boolean; readonly speedMps: number; readonly stopM: number };
  readonly immobilise: { readonly on: boolean; readonly durationS: number };
  readonly dot: {
    readonly on: boolean;
    readonly kind: 'burn' | 'bleed';
    readonly dps: number;
    readonly durationS: number;
  };
  readonly slow: { readonly on: boolean; readonly durationS: number; readonly factor: number };
  readonly lifesteal: { readonly on: boolean; readonly pct: number };
  readonly furniture: { readonly on: boolean; readonly strength: number; readonly wallDamage: number };
  readonly heal: { readonly on: boolean; readonly perS: number };
  readonly armour: { readonly on: boolean; readonly takenPct: number };
  readonly shield: { readonly on: boolean; readonly pctMaxHp: number };
  readonly invulnerable: { readonly on: boolean };
  readonly speedBoost: { readonly on: boolean; readonly factor: number };
  readonly attackSpeed: { readonly on: boolean; readonly factor: number };
}

/** Summon minions: who rises, how many, for how long, and how many may stand at once. */
export interface SummonSettings {
  readonly character: SummonCharacter;
  readonly count: number;
  readonly lifeS: number;
  readonly maxAlive: number;
  /** Where they rise: around the caster, or in front of the nearest enemy. */
  readonly near: 'caster' | 'enemy';
}

/** Lingering cloud: it is placed where the caster aims (range and radius in Behaviour) and chokes everyone inside. */
export interface CloudSettings {
  readonly lifeS: number;
  readonly chipDps: number;
  readonly speedFactor: number;
  readonly sightM: number;
}

/** When the ability may start (every set field must hold; null = no condition). */
export interface Conditions {
  readonly enemyWithinM: number | null;
  readonly ownHpBelowPct: number | null;
  readonly enemyHpBelowPct: number | null;
}

export interface Effects {
  /** Main colour of the magic (0xRRGGBB); the lighter and darker tones are derived from it. */
  readonly colour: number;
  /** 0..1 how many trail and spark particles it streams. */
  readonly particles: number;
  /** Size of the impact flash and ring, metres. */
  readonly impactM: number;
  /** 0..1 camera shake on impact. */
  readonly shake: number;
}

/** The existing sound ids played at each event (a custom upload for one of these ids replaces it everywhere it is used). */
export interface Sounds {
  readonly cast: string;
  readonly release: string;
  readonly impact: string;
}

export interface CustomAbility {
  /** `cab-<slug>` */
  readonly id: string;
  readonly name: string;
  readonly label: string;
  /** A draft cannot be equipped; ready abilities can. */
  readonly status: 'draft' | 'ready';
  /** Replaces the generated description when set. */
  readonly description: string | null;
  readonly shape: Shape;
  readonly timing: Timing;
  readonly behaviour: Behaviour;
  readonly mechanics: Mechanics;
  /** Used by the summon shape. */
  readonly summon: SummonSettings;
  /** Used by the cloud shape. */
  readonly cloud: CloudSettings;
  readonly conditions: Conditions;
  readonly effects: Effects;
  readonly sounds: Sounds;
  /** The two keyframes the body plays: the wind-up (chamber) and the release (strike). Empty = the stance the fighter already has. */
  readonly pose: StrikeEdit;
}

interface Range {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly label: string;
  readonly unit: string;
}
const r = (min: number, max: number, step: number, label: string, unit = ''): Range => ({
  min,
  max,
  step,
  label,
  unit,
});

/** Every number an admin can set, with its legal range. Anything outside is clamped when read, so a saved ability can never break the game. */
export const LIMITS = {
  castS: r(0.05, 5, 0.05, 'Activation / charge time', 's'),
  recoveryS: r(0, 5, 0.05, 'Recovery time', 's'),
  cooldownS: r(0.5, 120, 0.5, 'Cooldown', 's'),
  staminaCost: r(0, 100, 1, 'Energy cost'),
  activeS: r(0.5, 60, 0.5, 'Active duration', 's'),
  telegraphS: r(0.2, 3, 0.05, 'Warning time', 's'),
  rangeM: r(0.5, 25, 0.5, 'Range', 'm'),
  radiusM: r(0.2, 12, 0.1, 'Radius', 'm'),
  speedMps: r(2, 40, 1, 'Speed', 'm/s'),
  repeatHits: r(0, 9, 1, 'Extra hits'),
  repeatGapS: r(0.1, 1.5, 0.05, 'Gap between hits', 's'),
  fanCount: r(1, 9, 1, 'Shots'),
  fanSpreadDeg: r(5, 120, 1, 'Spread', '°'),
  moveFactor: r(0, 1, 0.05, 'Movement while casting'),
  damageMax: r(0, 400, 1, 'Maximum damage'),
  damageMin: r(0, 400, 1, 'Minimum damage'),
  fullWithinM: r(0, 25, 0.5, 'Full damage within', 'm'),
  executeBelow: r(0.05, 0.6, 0.05, 'Target health below'),
  executeBonus: r(10, 200, 5, 'Extra damage', '%'),
  stunS: r(0.1, 5, 0.1, 'Stun time', 's'),
  knockbackMps: r(0, 30, 0.5, 'Knockback strength', 'm/s'),
  launchM: r(0.3, 4, 0.1, 'Launch height', 'm'),
  launchS: r(0.2, 2, 0.1, 'Time in the air', 's'),
  fallDamage: r(0, 100, 1, 'Landing damage'),
  pullSpeed: r(2, 30, 1, 'Pull speed', 'm/s'),
  pullStopM: r(0.3, 4, 0.1, 'Stops in front of caster', 'm'),
  immobiliseS: r(0.1, 6, 0.1, 'Immobilised for', 's'),
  dotDps: r(1, 60, 1, 'Damage per second'),
  dotS: r(0.5, 15, 0.5, 'Lasts', 's'),
  slowS: r(0.5, 8, 0.5, 'Slowed for', 's'),
  slowFactor: r(0.1, 0.95, 0.05, 'Slowed to', 'x'),
  summonCount: r(1, 8, 1, 'Number of minions'),
  summonLifeS: r(2, 60, 1, 'Minions last', 's'),
  summonMax: r(1, 12, 1, 'Most alive at once'),
  cloudLifeS: r(1, 20, 0.5, 'Cloud lasts', 's'),
  cloudDps: r(1, 40, 1, 'Cloud damage per second'),
  cloudSpeed: r(0.2, 1, 0.05, 'Speed inside the cloud', 'x'),
  cloudSight: r(0.6, 6, 0.1, 'Sight inside the cloud', 'm'),
  lifestealPct: r(5, 100, 5, 'Health regained from damage', '%'),
  strength: r(0, 400, 10, 'Impact force on furniture'),
  wallDamage: r(0, 300, 10, 'Damage to breakable walls'),
  healPerS: r(1, 40, 1, 'Healing per second'),
  armourTaken: r(10, 95, 5, 'Damage taken', '%'),
  shieldPct: r(5, 100, 5, 'Shield, share of max health', '%'),
  speedFactor: r(0.5, 2, 0.05, 'Movement speed'),
  attackSpeedFactor: r(0.6, 2, 0.05, 'Attack speed'),
  enemyWithin: r(0.5, 25, 0.5, 'Enemy within', 'm'),
  hpBelowPct: r(5, 95, 5, 'Health below', '%'),
  particles: r(0, 1, 0.1, 'Particles'),
  impactM: r(0.2, 6, 0.1, 'Impact size', 'm'),
  shake: r(0, 1, 0.1, 'Screen shake'),
} as const satisfies Record<string, Range>;

const clamp = (v: number, lim: Range): number => {
  const q = Math.round(Math.min(lim.max, Math.max(lim.min, v)) / lim.step) * lim.step;
  return Math.round(Math.min(lim.max, Math.max(lim.min, q)) * 1000) / 1000;
};
const num = (raw: unknown, fallback: number, lim: Range): number =>
  clamp(typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback, lim);
const flag = (raw: unknown, fallback: boolean): boolean => (typeof raw === 'boolean' ? raw : fallback);
const obj = (raw: unknown): Record<string, unknown> =>
  typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};

export const DEFAULT_ABILITY: Omit<CustomAbility, 'id' | 'name' | 'label'> = {
  status: 'draft',
  description: null,
  shape: 'projectile',
  timing: {
    castS: 0.4,
    recoveryS: 0.3,
    cooldownS: 6,
    staminaCost: 20,
    activeS: 6,
    untilHit: false,
    telegraphS: 0.8,
    interruptible: true,
  },
  behaviour: {
    rangeM: 10,
    radiusM: 0.4,
    speedMps: 18,
    repeatHits: 0,
    repeatGapS: 0.3,
    fanCount: 1,
    fanSpreadDeg: 30,
    atTarget: false,
    moveFactor: 0.3,
  },
  mechanics: {
    damage: { on: true, max: 60, min: 40, fullWithinM: 3 },
    execute: { on: false, belowHp: 0.3, bonusPct: 50 },
    stun: { on: false, durationS: 1 },
    knockdown: { on: false },
    knockback: { on: true, mps: 3 },
    launch: { on: false, heightM: 1.5, airS: 0.8, fallDamage: 10 },
    pull: { on: false, speedMps: 12, stopM: 1.2 },
    immobilise: { on: false, durationS: 1.5 },
    dot: { on: false, kind: 'burn', dps: 10, durationS: 3 },
    slow: { on: false, durationS: 3, factor: 0.5 },
    lifesteal: { on: false, pct: 30 },
    furniture: { on: false, strength: 200, wallDamage: 0 },
    heal: { on: false, perS: 8 },
    armour: { on: false, takenPct: 60 },
    shield: { on: false, pctMaxHp: 25 },
    invulnerable: { on: false },
    speedBoost: { on: false, factor: 1.3 },
    attackSpeed: { on: false, factor: 1.3 },
  },
  summon: { character: 'zombie-walker', count: 3, lifeS: 14, maxAlive: 4, near: 'caster' },
  cloud: { lifeS: 8, chipDps: 8, speedFactor: 0.6, sightM: 1.6 },
  conditions: { enemyWithinM: null, ownHpBelowPct: null, enemyHpBelowPct: null },
  effects: { colour: 0x4aa8ff, particles: 0.6, impactM: 1.2, shake: 0.2 },
  sounds: { cast: 'fireball-charge', release: 'fireball-cast', impact: 'fireball-boom' },
  pose: { chamber: {}, strike: {} },
};

const slug = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);

/** The id a new ability gets from its name (unique among `taken`). */
export function newAbilityId(name: string, taken: ReadonlySet<string>): string {
  const base = `${CUSTOM_ABILITY_PREFIX}${slug(name) || 'ability'}`;
  if (!taken.has(base)) return base;
  for (let i = 2; i < 1000; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${Date.now()}`;
}

const cleanText = (raw: unknown, max: number): string =>
  typeof raw === 'string'
    ? raw
        .replace(/\p{Cc}/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
    : '';

const SOUND_ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const nullable = (raw: unknown, lim: Range): number | null =>
  typeof raw === 'number' && Number.isFinite(raw) ? clamp(raw, lim) : null;

function cleanPoseEdit(raw: unknown): PoseEdit {
  const p = obj(raw);
  const out: { -readonly [K in keyof PoseEdit]: PoseEdit[K] } = {};
  const ang = (v: unknown, lo: number, hi: number): number | null =>
    typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : null;
  const lean = ang(p.lean, -60, 60);
  if (lean !== null) out.lean = lean;
  const head = ang(p.head, -60, 60);
  if (head !== null) out.head = head;
  for (const k of ['armFront', 'armBack', 'legFront', 'legBack'] as const) {
    const l = obj(p[k]);
    const root = ang(l.root, -180, 180);
    const bend = ang(l.bend, -170, 170);
    if (root !== null && bend !== null) out[k] = { root, bend };
  }
  return out;
}

/** Keep a saved record only if it is whole; every number is clamped to its range and every unknown field dropped. Null when it is not an ability at all. */
export function cleanCustomAbility(raw: unknown): CustomAbility | null {
  const o = obj(raw);
  const id = typeof o.id === 'string' && /^cab-[a-z0-9-]{1,40}$/.test(o.id) ? o.id : '';
  const name = cleanText(o.name, ABILITY_NAME_MAX);
  if (!id || !name) return null;
  const label = cleanText(o.label, ABILITY_LABEL_MAX).toUpperCase() || name.slice(0, ABILITY_LABEL_MAX).toUpperCase();
  const d = DEFAULT_ABILITY;
  const shape = (SHAPES as readonly unknown[]).includes(o.shape) ? (o.shape as Shape) : d.shape;
  const t = obj(o.timing);
  const b = obj(o.behaviour);
  const m = obj(o.mechanics);
  const g = (k: MechanicId): Record<string, unknown> => obj(m[k]);
  const dm = d.mechanics;
  const dmgMax = num(g('damage').max, dm.damage.max, LIMITS.damageMax);
  const dmgMin = Math.min(dmgMax, num(g('damage').min, dm.damage.min, LIMITS.damageMin));
  const sm = obj(o.summon);
  const cl = obj(o.cloud);
  const c = obj(o.conditions);
  const e = obj(o.effects);
  const s = obj(o.sounds);
  const sound = (v: unknown, fb: string): string => (typeof v === 'string' && SOUND_ID.test(v) ? v : fb);
  const colour =
    typeof e.colour === 'number' && Number.isInteger(e.colour) && e.colour >= 0 && e.colour <= 0xffffff
      ? e.colour
      : d.effects.colour;
  const p = obj(o.pose);
  return {
    id,
    name,
    label,
    status: o.status === 'ready' ? 'ready' : 'draft',
    description: cleanText(o.description, 20_000) || null,
    shape,
    timing: {
      castS: num(t.castS, d.timing.castS, LIMITS.castS),
      recoveryS: num(t.recoveryS, d.timing.recoveryS, LIMITS.recoveryS),
      cooldownS: num(t.cooldownS, d.timing.cooldownS, LIMITS.cooldownS),
      staminaCost: num(t.staminaCost, d.timing.staminaCost, LIMITS.staminaCost),
      activeS: num(t.activeS, d.timing.activeS, LIMITS.activeS),
      untilHit: flag(t.untilHit, false),
      telegraphS: num(t.telegraphS, d.timing.telegraphS, LIMITS.telegraphS),
      interruptible: flag(t.interruptible, true),
    },
    behaviour: {
      rangeM: num(b.rangeM, d.behaviour.rangeM, LIMITS.rangeM),
      radiusM: num(b.radiusM, d.behaviour.radiusM, LIMITS.radiusM),
      speedMps: num(b.speedMps, d.behaviour.speedMps, LIMITS.speedMps),
      repeatHits: num(b.repeatHits, 0, LIMITS.repeatHits),
      repeatGapS: num(b.repeatGapS, d.behaviour.repeatGapS, LIMITS.repeatGapS),
      fanCount: num(b.fanCount, 1, LIMITS.fanCount),
      fanSpreadDeg: num(b.fanSpreadDeg, d.behaviour.fanSpreadDeg, LIMITS.fanSpreadDeg),
      atTarget: flag(b.atTarget, false),
      moveFactor: num(b.moveFactor, d.behaviour.moveFactor, LIMITS.moveFactor),
    },
    mechanics: {
      damage: {
        on: flag(g('damage').on, dm.damage.on),
        max: dmgMax,
        min: dmgMin,
        fullWithinM: num(g('damage').fullWithinM, dm.damage.fullWithinM, LIMITS.fullWithinM),
      },
      execute: {
        on: flag(g('execute').on, false),
        belowHp: num(g('execute').belowHp, dm.execute.belowHp, LIMITS.executeBelow),
        bonusPct: num(g('execute').bonusPct, dm.execute.bonusPct, LIMITS.executeBonus),
      },
      stun: { on: flag(g('stun').on, false), durationS: num(g('stun').durationS, dm.stun.durationS, LIMITS.stunS) },
      knockdown: { on: flag(g('knockdown').on, false) },
      knockback: {
        on: flag(g('knockback').on, dm.knockback.on),
        mps: num(g('knockback').mps, dm.knockback.mps, LIMITS.knockbackMps),
      },
      launch: {
        on: flag(g('launch').on, false),
        heightM: num(g('launch').heightM, dm.launch.heightM, LIMITS.launchM),
        airS: num(g('launch').airS, dm.launch.airS, LIMITS.launchS),
        fallDamage: num(g('launch').fallDamage, dm.launch.fallDamage, LIMITS.fallDamage),
      },
      pull: {
        on: flag(g('pull').on, false),
        speedMps: num(g('pull').speedMps, dm.pull.speedMps, LIMITS.pullSpeed),
        stopM: num(g('pull').stopM, dm.pull.stopM, LIMITS.pullStopM),
      },
      immobilise: {
        on: flag(g('immobilise').on, false),
        durationS: num(g('immobilise').durationS, dm.immobilise.durationS, LIMITS.immobiliseS),
      },
      dot: {
        on: flag(g('dot').on, false),
        kind: g('dot').kind === 'bleed' ? 'bleed' : 'burn',
        dps: num(g('dot').dps, dm.dot.dps, LIMITS.dotDps),
        durationS: num(g('dot').durationS, dm.dot.durationS, LIMITS.dotS),
      },
      slow: {
        on: flag(g('slow').on, false),
        durationS: num(g('slow').durationS, dm.slow.durationS, LIMITS.slowS),
        factor: num(g('slow').factor, dm.slow.factor, LIMITS.slowFactor),
      },
      lifesteal: {
        on: flag(g('lifesteal').on, false),
        pct: num(g('lifesteal').pct, dm.lifesteal.pct, LIMITS.lifestealPct),
      },
      furniture: {
        on: flag(g('furniture').on, false),
        strength: num(g('furniture').strength, dm.furniture.strength, LIMITS.strength),
        wallDamage: num(g('furniture').wallDamage, 0, LIMITS.wallDamage),
      },
      heal: { on: flag(g('heal').on, false), perS: num(g('heal').perS, dm.heal.perS, LIMITS.healPerS) },
      armour: {
        on: flag(g('armour').on, false),
        takenPct: num(g('armour').takenPct, dm.armour.takenPct, LIMITS.armourTaken),
      },
      shield: {
        on: flag(g('shield').on, false),
        pctMaxHp: num(g('shield').pctMaxHp, dm.shield.pctMaxHp, LIMITS.shieldPct),
      },
      invulnerable: { on: flag(g('invulnerable').on, false) },
      speedBoost: {
        on: flag(g('speedBoost').on, false),
        factor: num(g('speedBoost').factor, dm.speedBoost.factor, LIMITS.speedFactor),
      },
      attackSpeed: {
        on: flag(g('attackSpeed').on, false),
        factor: num(g('attackSpeed').factor, dm.attackSpeed.factor, LIMITS.attackSpeedFactor),
      },
    },
    summon: {
      character: SUMMON_CHARACTERS.some(([id]) => id === sm.character)
        ? (sm.character as SummonCharacter)
        : d.summon.character,
      count: num(sm.count, d.summon.count, LIMITS.summonCount),
      lifeS: num(sm.lifeS, d.summon.lifeS, LIMITS.summonLifeS),
      maxAlive: num(sm.maxAlive, d.summon.maxAlive, LIMITS.summonMax),
      near: sm.near === 'enemy' ? 'enemy' : 'caster',
    },
    cloud: {
      lifeS: num(cl.lifeS, d.cloud.lifeS, LIMITS.cloudLifeS),
      chipDps: num(cl.chipDps, d.cloud.chipDps, LIMITS.cloudDps),
      speedFactor: num(cl.speedFactor, d.cloud.speedFactor, LIMITS.cloudSpeed),
      sightM: num(cl.sightM, d.cloud.sightM, LIMITS.cloudSight),
    },
    conditions: {
      enemyWithinM: nullable(c.enemyWithinM, LIMITS.enemyWithin),
      ownHpBelowPct: nullable(c.ownHpBelowPct, LIMITS.hpBelowPct),
      enemyHpBelowPct: nullable(c.enemyHpBelowPct, LIMITS.hpBelowPct),
    },
    effects: {
      colour,
      particles: num(e.particles, d.effects.particles, LIMITS.particles),
      impactM: num(e.impactM, d.effects.impactM, LIMITS.impactM),
      shake: num(e.shake, d.effects.shake, LIMITS.shake),
    },
    sounds: {
      cast: sound(s.cast, d.sounds.cast),
      release: sound(s.release, d.sounds.release),
      impact: sound(s.impact, d.sounds.impact),
    },
    pose: { chamber: cleanPoseEdit(p.chamber), strike: cleanPoseEdit(p.strike) },
  };
}

/** A new draft with these defaults. */
export function newAbility(name: string, taken: ReadonlySet<string>): CustomAbility {
  const clean = cleanText(name, ABILITY_NAME_MAX) || 'New ability';
  return cleanCustomAbility({
    ...DEFAULT_ABILITY,
    id: newAbilityId(clean, taken),
    name: clean,
    label: clean.slice(0, ABILITY_LABEL_MAX),
  })!;
}

/** A copy under a new name, as a draft. */
export function duplicateAbility(a: CustomAbility, taken: ReadonlySet<string>): CustomAbility {
  const name = cleanText(`${a.name} copy`, ABILITY_NAME_MAX);
  return { ...a, id: newAbilityId(name, taken), name, status: 'draft' };
}

// ---- compile

/** A tone of the colour: `k` below 1 darkens, above 1 lightens towards white. */
function tone(colour: number, k: number): number {
  const ch = (shift: number): number => {
    const v = (colour >> shift) & 0xff;
    return Math.min(255, Math.round(k <= 1 ? v * k : v + (255 - v) * (k - 1)));
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export function lookOf(a: CustomAbility): MagicLook {
  const { colour, particles, impactM, shake } = a.effects;
  const rich = particles;
  return {
    palette: { deep: tone(colour, 0.45), hot: colour, bright: tone(colour, 1.5), core: tone(colour, 1.9) },
    charge: { gatherRadiusM: 1.2, motesPerS: Math.round(20 + 120 * rich), coreMaxM: 0.2 },
    flight: { trailPerS: Math.round(150 * rich), sparksPerS: Math.round(60 * rich), shimmer: rich > 0.3 },
    impact: {
      flashM: impactM * 0.7,
      sparks: Math.round(50 * rich),
      motes: Math.round(40 * rich),
      ringM: impactM,
      shake,
      groundFire: false,
    },
    hitFlash: 0xffffff,
  };
}

/** Why a setting has no effect (shown beside the editor): turned on but not meaningful for the chosen shape. */
export function compileNotes(a: CustomAbility): string[] {
  const notes: string[] = [];
  if (a.shape === 'summon' || a.shape === 'cloud')
    notes.push(
      `A ${SHAPE_LABEL[a.shape].toLowerCase()} uses its own settings; the damage and effect switches do not apply.`,
    );
  for (const id of a.shape === 'summon' || a.shape === 'cloud' ? [] : MECHANIC_IDS) {
    const on = (a.mechanics[id] as { on: boolean }).on;
    if (on && !mechanicApplies(id, a.shape))
      notes.push(`${MECHANIC_LABEL[id]} does nothing on a ${SHAPE_LABEL[a.shape].toLowerCase()}.`);
  }
  if (
    a.shape !== 'buff' &&
    a.shape !== 'summon' &&
    a.shape !== 'cloud' &&
    !a.mechanics.damage.on &&
    !a.mechanics.stun.on &&
    !a.mechanics.immobilise.on &&
    !a.mechanics.pull.on &&
    !a.mechanics.dot.on &&
    !a.mechanics.slow.on &&
    !a.mechanics.knockdown.on &&
    !a.mechanics.knockback.on
  )
    notes.push('Nothing is switched on that affects an opponent, so this ability does nothing to them.');
  if (
    a.shape === 'buff' &&
    !MECHANIC_IDS.some((id) => mechanicApplies(id, 'buff') && (a.mechanics[id] as { on: boolean }).on)
  )
    notes.push('A power-up needs at least one effect: healing, armour, a shield, invulnerability or a speed boost.');
  return notes;
}

export const MECHANIC_LABEL: Readonly<Record<MechanicId, string>> = {
  damage: 'Damage',
  execute: 'Bonus against weak targets',
  stun: 'Stun',
  knockdown: 'Knockdown',
  knockback: 'Knockback / push',
  launch: 'Launch into the air',
  pull: 'Pull / grab',
  immobilise: 'Immobilise',
  dot: 'Damage over time',
  slow: 'Slow',
  lifesteal: 'Lifesteal',
  furniture: 'Furniture and wall impact',
  heal: 'Healing',
  armour: 'Armour',
  shield: 'Shield',
  invulnerable: 'Invulnerability',
  speedBoost: 'Movement speed',
  attackSpeed: 'Attack speed',
};

function payloadOf(a: CustomAbility): AbilityPayload {
  const m = a.mechanics;
  const hit = a.shape !== 'buff' && a.shape !== 'summon' && a.shape !== 'cloud';
  const dmg = hit && m.damage.on ? m.damage.max : 0;
  const falloff =
    hit && m.damage.on && m.damage.min < m.damage.max && m.damage.max > 0
      ? { fullWithinM: m.damage.fullWithinM, minFactor: Math.max(0.05, m.damage.min / m.damage.max) }
      : undefined;
  return {
    damage: dmg,
    knockbackMps: hit && m.knockback.on ? m.knockback.mps : 0,
    heavy: hit && m.knockdown.on,
    strength: hit && m.furniture.on ? m.furniture.strength : 0,
    ...(hit && m.dot.on && m.dot.kind === 'burn' ? { burn: { dps: m.dot.dps, durationS: m.dot.durationS } } : {}),
    ...(hit && m.dot.on && m.dot.kind === 'bleed' ? { bleed: true, bleedDps: m.dot.dps, bleedS: m.dot.durationS } : {}),
    ...(falloff ? { falloff } : {}),
    ...(hit && m.stun.on ? { stunS: m.stun.durationS } : {}),
    ...(hit && m.slow.on ? { slow: { durationS: m.slow.durationS, speedFactor: m.slow.factor } } : {}),
    // Holding still wins over a mere slow when both are on.
    ...(hit && m.immobilise.on ? { slow: { durationS: m.immobilise.durationS, speedFactor: 0.05 } } : {}),
    ...(hit && m.pull.on ? { pull: { speedMps: m.pull.speedMps, stopM: m.pull.stopM } } : {}),
    ...(hit && m.lifesteal.on ? { lifesteal: m.lifesteal.pct / 100 } : {}),
    ...(hit && m.execute.on ? { finisher: { belowHp: m.execute.belowHp, bonus: m.execute.bonusPct / 100 } } : {}),
    ...(hit && m.furniture.on && m.furniture.wallDamage > 0 ? { wallDamage: m.furniture.wallDamage } : {}),
  };
}

function deliveryOf(a: CustomAbility): Delivery {
  const b = a.behaviour;
  const m = a.mechanics;
  switch (a.shape) {
    case 'strike':
      return {
        type: 'strike',
        reachM: b.rangeM,
        radiusM: b.radiusM,
        ...(b.repeatHits > 0 ? { repeat: { extra: b.repeatHits, gapS: b.repeatGapS } } : {}),
      };
    case 'projectile':
      return {
        type: 'projectile',
        speedMps: b.speedMps,
        radiusM: Math.min(b.radiusM, 1.5),
        maxRangeM: b.rangeM,
        ...(b.fanCount > 1 ? { fan: { count: b.fanCount, spreadRad: (b.fanSpreadDeg * Math.PI) / 180 } } : {}),
        ...(m.launch.on
          ? { lift: { liftS: m.launch.airS, liftM: m.launch.heightM, fallDamage: m.launch.fallDamage } }
          : {}),
      };
    case 'nova':
      return {
        type: 'nova',
        radiusM: b.radiusM,
        telegraphS: a.timing.telegraphS,
        ...(b.atTarget ? { atTarget: true } : {}),
      };
    case 'dash':
      return { type: 'dash', distanceM: b.rangeM, speedMps: b.speedMps, hitRadiusM: b.radiusM };
    case 'buff': {
      const t = a.timing;
      return {
        type: 'buff',
        durationS: t.untilHit ? 60 : t.activeS,
        speedFactor: m.speedBoost.on ? m.speedBoost.factor : 1,
        damageTakenFactor: m.armour.on ? m.armour.takenPct / 100 : 1,
        ...(m.attackSpeed.on ? { attackSpeedFactor: m.attackSpeed.factor } : {}),
        ...(m.shield.on ? { shieldFraction: m.shield.pctMaxHp / 100 } : {}),
        ...(m.heal.on ? { healPerS: m.heal.perS } : {}),
        ...(m.invulnerable.on ? { invulnerable: true } : {}),
        ...(t.untilHit ? { endsOnHit: true } : {}),
      };
    }
    case 'summon': {
      const sm = a.summon;
      return {
        type: 'summon',
        character: sm.character,
        count: sm.count,
        lifeS: sm.lifeS,
        maxAlive: sm.maxAlive,
        near: sm.near,
        tag: a.id,
      };
    }
    case 'cloud': {
      const cl = a.cloud;
      return {
        type: 'cloud',
        radiusM: b.radiusM,
        lifeS: cl.lifeS,
        armS: 0.5,
        fog: { sightM: cl.sightM, speedFactor: cl.speedFactor, chipDps: cl.chipDps, stackAfterS: 99 },
      };
    }
  }
}

/** The sentence an ability's description is made from, always from the settings (never typed twice). */
export function describeAbility(a: CustomAbility): string {
  if (a.description) return a.description;
  const { timing: t, behaviour: b, mechanics: m } = a;
  const parts: string[] = [];
  const lead = t.castS > 0.3 ? `After a ${t.castS}-second charge, ` : '';
  const cap = (s: string): string => (lead ? s : s.charAt(0).toUpperCase() + s.slice(1));
  if (a.shape === 'summon') {
    const sm = a.summon;
    const who = SUMMON_CHARACTERS.find(([id]) => id === sm.character)?.[1].toLowerCase() ?? 'minions';
    parts.push(
      `${lead}${cap(`he raises ${sm.count} ${who}${sm.count === 1 ? '' : 's'} ${sm.near === 'enemy' ? 'around his nearest enemy' : 'around himself'}; they fight for ${sm.lifeS} seconds, up to ${sm.maxAlive} at once.`)}`,
    );
  } else if (a.shape === 'cloud') {
    const cl = a.cloud;
    parts.push(
      `${lead}${cap(`he releases a ${b.radiusM} m cloud up to ${b.rangeM} m away that lasts ${cl.lifeS} seconds, hurting everyone inside for ${cl.chipDps} per second, slowing them to ${Math.round(cl.speedFactor * 100)}% speed and cutting their sight to ${cl.sightM} m.`)}`,
    );
  } else if (a.shape === 'buff') {
    const bits: string[] = [];
    if (m.armour.on) bits.push(`takes ${m.armour.takenPct}% of normal damage`);
    if (m.shield.on) bits.push(`gains a shield worth ${m.shield.pctMaxHp}% of maximum health`);
    if (m.invulnerable.on) bits.push('cannot be hurt');
    if (m.heal.on) bits.push(`heals ${m.heal.perS} health per second`);
    if (m.speedBoost.on) bits.push(`moves at ${Math.round(m.speedBoost.factor * 100)}% speed`);
    if (m.attackSpeed.on) bits.push(`attacks at ${Math.round(m.attackSpeed.factor * 100)}% speed`);
    const span = t.untilHit ? 'until he lands a blow' : `for ${t.activeS} seconds`;
    parts.push(`${lead}${cap(bits.length ? `he ${bits.join(', ')} ${span}.` : `he powers up ${span}.`)}`);
  } else {
    const shapeText: Record<'strike' | 'projectile' | 'nova' | 'dash', string> = {
      strike: `a close blow reaching ${b.rangeM} m${b.repeatHits > 0 ? `, followed by ${b.repeatHits} more` : ''}`,
      projectile: `${b.fanCount > 1 ? `${b.fanCount} shots` : 'a shot'} flying up to ${b.rangeM} m`,
      nova: `a ${b.radiusM} m burst ${b.atTarget ? 'where he aims' : 'around him'}`,
      dash: `a rush of ${b.rangeM} m`,
    };
    const hitText: string[] = [];
    if (m.damage.on)
      hitText.push(
        m.damage.min < m.damage.max
          ? `deals ${m.damage.min} to ${m.damage.max} damage`
          : `deals ${m.damage.max} damage`,
      );
    if (m.execute.on)
      hitText.push(`${m.execute.bonusPct}% more against targets below ${Math.round(m.execute.belowHp * 100)}% health`);
    if (m.stun.on) hitText.push(`stuns for ${m.stun.durationS} seconds`);
    if (m.knockdown.on) hitText.push('knocks down');
    if (m.knockback.on && m.knockback.mps > 0) hitText.push('pushes back');
    if (m.launch.on) hitText.push(`launches ${m.launch.heightM} m into the air`);
    if (m.pull.on) hitText.push('pulls the target in');
    if (m.immobilise.on) hitText.push(`holds it still for ${m.immobilise.durationS} seconds`);
    if (m.slow.on) hitText.push(`slows to ${Math.round(m.slow.factor * 100)}% speed for ${m.slow.durationS} seconds`);
    if (m.dot.on)
      hitText.push(
        `${m.dot.kind === 'burn' ? 'burns' : 'bleeds'} for ${m.dot.dps} per second over ${m.dot.durationS} seconds`,
      );
    if (m.lifesteal.on) hitText.push(`heals him for ${m.lifesteal.pct}% of the damage`);
    parts.push(
      `${lead}${cap(shapeText[a.shape as keyof typeof shapeText])}${hitText.length ? ` ${hitText.join(', ')}.` : '.'}`,
    );
  }
  const c = a.conditions;
  const cond: string[] = [];
  if (c.enemyWithinM !== null) cond.push(`an enemy is within ${c.enemyWithinM} m`);
  if (c.ownHpBelowPct !== null) cond.push(`his health is below ${c.ownHpBelowPct}%`);
  if (c.enemyHpBelowPct !== null) cond.push(`an enemy is below ${c.enemyHpBelowPct}% health`);
  if (cond.length) parts.push(`Only usable when ${cond.join(' and ')}.`);
  return parts.join(' ');
}

/** The ability as the shared framework runs it. Every setting that has an effect on the chosen shape ends up in this definition. */
export function compileAbility(a: CustomAbility): AbilityDef {
  const c = a.conditions;
  const condition = {
    ...(c.enemyWithinM !== null ? { enemyWithinM: c.enemyWithinM } : {}),
    ...(c.ownHpBelowPct !== null ? { ownHpBelow: c.ownHpBelowPct / 100 } : {}),
    ...(c.enemyHpBelowPct !== null ? { enemyHpBelow: c.enemyHpBelowPct / 100 } : {}),
  };
  return {
    id: a.id,
    name: a.name,
    label: a.label,
    description: describeAbility(a),
    slot: 'a1',
    staminaCost: a.timing.staminaCost,
    cooldownS: a.timing.cooldownS,
    castS: a.timing.castS,
    recoveryS: a.timing.recoveryS,
    aimRangeM: Math.max(a.behaviour.rangeM, a.shape === 'nova' ? a.behaviour.radiusM : 0) + 1,
    moveFactor: a.behaviour.moveFactor,
    interruptible: a.timing.interruptible,
    holdsCooldown: a.shape === 'buff',
    payload: payloadOf(a),
    delivery: deliveryOf(a),
    vfx: 'custom',
    sfx: { ...a.sounds },
    look: lookOf(a),
    ...(Object.keys(condition).length ? { condition } : {}),
  };
}

/** Custom abilities that are still drafts: runnable on the test bench, never offered for a fighter's slots. */
export const DRAFT_ABILITIES = new Set<string>();

/** Put every ability where the kit lookups find it (one single-ability kit each); drafts and removed ones are taken out. Built-in kits are never replaced. */
export function registerCustomAbilities(list: readonly CustomAbility[]): void {
  const table = ABILITY_KITS as Record<string, AbilityKit>;
  for (const k of Object.keys(table)) if (k.startsWith(CUSTOM_ABILITY_PREFIX)) delete table[k];
  DRAFT_ABILITIES.clear();
  // Only the non-slot parts (ultimate charge, passive, icons) come from the template; any built-in kit supplies them.
  const template = Object.entries(table).find(([k]) => !k.startsWith(CUSTOM_ABILITY_PREFIX))![1];
  for (const a of list) {
    // Drafts are registered too, so the test bench can run one, but the fighter picker never offers them.
    if (a.status !== 'ready') DRAFT_ABILITIES.add(a.id);
    const def = compileAbility(a);
    table[a.id] = { ...template, a1: def, a2: def, a3: def, a4: def, a5: def, ult: def };
  }
}

/** The custom abilities that fighters currently hold (by id), so an ability in use is never deleted or pulled back to a draft. */
export function abilitiesInUse(
  fighters: readonly { name: string; abilities: Readonly<Record<string, { kit: string }>> }[],
): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const f of fighters)
    for (const ref of Object.values(f.abilities))
      if (ref.kit.startsWith(CUSTOM_ABILITY_PREFIX)) {
        const users = out.get(ref.kit) ?? [];
        if (!users.includes(f.name)) users.push(f.name);
        out.set(ref.kit, users);
      }
  return out;
}
