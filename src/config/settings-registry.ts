import { BUILT_IN_LIBRARY } from '../characters/library';
import { adminCharacters, allPlayableFighters } from '../characters/roster';
import { ARENA_LABELS, ARENA_SHOWN } from '../data/arenas/arena-flags';
import { CLASH } from '../data/combat/clash';
import { CLASH_CONTEXTS, CLASH_MODEL, CLASH_STYLES, CLASH_TRAITS } from '../data/combat/clash-model';
import { ELECTRIC_STUN } from '../data/combat/electric-stun';
import { SECONDARY_MOTION } from '../data/combat/secondary-motion';
import { THROWING } from '../data/combat/throwing';
import { FIGHTER_POOL } from '../data/fighters/pool-flags';
import {
  FINISHER_MAX_S,
  FINISHER_MIN_S,
  FINISHER_SOUNDS,
  FINISHER_STYLES,
  FINISHERS,
} from '../data/finishers/finishers';
import { BOSS_OVERRIDES, BOSS_RULES, BOSS_TRAIT_OVERRIDES, BOSS_TRAITS } from '../data/modes/boss-rules';
import { MODE_ENABLED } from '../data/modes/mode-flags';
import { TOURNAMENT_RULES } from '../data/modes/tournament-rules';
import { PROP_KINDS } from '../data/objects/props';
import {
  THROW_CATEGORIES,
  THROW_FACTORS,
  THROW_KNOCKDOWN,
  THROW_PROPS,
  type ThrowCategory,
  type ThrowFactorId,
  type ThrowTuning,
} from '../data/objects/throw-damage';
import { DISPLAY } from '../data/presentation/display';
import { BUTTON_LAYOUT, LAYOUT_LIMITS, MENU_BUTTONS } from '../data/presentation/menu-buttons';

/**
 * The game settings the Admin Configuration Manager can change (owner request 03/12/2026; REQ-BE-6). Each is one number in an existing data object
 * (`src/data/...`), named here with its limits, so a setting can only ever be set to a sensible value and nothing outside this list can be touched.
 * The game reads these objects at the moment it uses them, so `applySettings` at start-up is enough: no system needs to know about the registry.
 *
 * The data objects are `as const` for the compiler only; at run time they are plain objects, which is what lets a setting replace one value.
 */
export interface SettingDef {
  readonly id: string;
  readonly label: string;
  readonly group: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** A choice between named values, drawn as a list instead of a number box. */
  readonly options?: readonly { readonly label: string; readonly value: number }[];
  /** The data object and the field in it. */
  readonly target: Record<string, unknown>;
  readonly key: string;
}

/** Not under `tournament.`: it is set by the reset button, never typed into the rules form. */
export const PUBLIC_RESET_ID = 'scoreboard.publicReset';

const def = (
  id: string,
  group: string,
  label: string,
  target: object,
  key: string,
  min: number,
  max: number,
  step: number,
): SettingDef => ({ id, group, label, target: target as Record<string, unknown>, key, min, max, step });

const MODE_LABELS: Readonly<Record<string, string>> = {
  tournament: 'Tournament',
  battle: '1 vs 1 Battle',
  '2v2': '2 vs 2',
  '4v4': '4 vs 4',
  boss: 'Boss Battle',
  '3v3': 'Tag Team',
  'hide-seek': 'Hide and Seek Nightmare',
  parkour: 'Parkour Challenge',
  survival: 'Zombie Survival',
};

/** Each fighter's own boss figures (owner, 17/12/2026): 0 = use the Boss Battle defaults above, anything above 0 replaces that figure for this boss only. */
const bossOwnSettings = (): SettingDef[] =>
  adminCharacters(BUILT_IN_LIBRARY).flatMap((c) => {
    BOSS_OVERRIDES[c.id] ??= {
      sizeMultiplier: 0,
      healthMultiplier: 0,
      speedMultiplier: 0,
      cooldownMultiplier: 0,
      damageMultiplier: 0,
    };
    const own = BOSS_OVERRIDES[c.id]!;
    BOSS_TRAIT_OVERRIDES[c.id] ??= {
      knockbackTaken: 0,
      stunTaken: 0,
      pace: 0,
      agility: 0,
      whiffRecoveryS: 0,
      knockbackDealt: 0,
    };
    const mine = BOSS_TRAIT_OVERRIDES[c.id]!;
    const g = `Boss: ${c.displayName ?? c.id}`;
    return [
      def(`boss.${c.id}.size`, g, 'Size (0 = default)', own, 'sizeMultiplier', 0, 3, 0.05),
      def(`boss.${c.id}.health`, g, 'Health multiplier (0 = default)', own, 'healthMultiplier', 0, 20, 0.25),
      def(`boss.${c.id}.speed`, g, 'Speed multiplier (0 = default)', own, 'speedMultiplier', 0, 1.5, 0.05),
      def(`boss.${c.id}.cooldown`, g, 'Cooldown multiplier (0 = default)', own, 'cooldownMultiplier', 0, 4, 0.1),
      def(`boss.${c.id}.damage`, g, 'Damage multiplier (0 = default)', own, 'damageMultiplier', 0, 4, 0.05),
      // Its own boss traits (owner, 18/12/2026: every boss unique); 0 = its profile's figure.
      def(`boss.${c.id}.knockbackTaken`, g, 'Share of a push taken (0 = default)', mine, 'knockbackTaken', 0, 1, 0.05),
      def(`boss.${c.id}.stunTaken`, g, 'Share of a stun suffered (0 = default)', mine, 'stunTaken', 0, 1, 0.05),
      def(`boss.${c.id}.pace`, g, 'Swing and cast speed (0 = default)', mine, 'pace', 0, 1, 0.05),
      def(`boss.${c.id}.agility`, g, 'Turning, braking and dodging (0 = default)', mine, 'agility', 0, 1, 0.05),
      def(
        `boss.${c.id}.whiffRecoveryS`,
        g,
        'Seconds open after a missed heavy (0 = default)',
        mine,
        'whiffRecoveryS',
        0,
        2,
        0.05,
      ),
      def(
        `boss.${c.id}.knockbackDealt`,
        g,
        'How much harder it pushes (0 = default)',
        mine,
        'knockbackDealt',
        0,
        2,
        0.05,
      ),
    ];
  });

/** The Clash model (Clash Admin Panel, 17/12/2026): weight, style, trait, probability, base damage and tapping numbers. */
const clashModelSettings = (): SettingDef[] => {
  const G = 'Punch Clash';
  const out: SettingDef[] = [
    def('clash.weightRefKg', G, 'Clash weight: reference mass (kg)', CLASH_MODEL.weight, 'refKg', 20, 300, 1),
    def(
      'clash.weightExponent',
      G,
      'Clash weight: strength of the weight term',
      CLASH_MODEL.weight,
      'exponent',
      0,
      1,
      0.05,
    ),
    def('clash.weightMin', G, 'Clash weight: lowest weight term', CLASH_MODEL.weight, 'min', 0.5, 1, 0.01),
    def('clash.weightMax', G, 'Clash weight: highest weight term', CLASH_MODEL.weight, 'max', 1, 2, 0.01),
    def(
      'clash.strengthPerPower',
      G,
      'Clash: bonus per 1.0 of Power above normal',
      CLASH_MODEL,
      'strengthPerPower',
      -1,
      1,
      0.01,
    ),
    def(
      'clash.durabilityPerDefence',
      G,
      'Clash: bonus per 1.0 of Defence above normal',
      CLASH_MODEL,
      'durabilityPerDefence',
      -1,
      1,
      0.01,
    ),
    def(
      'clash.diminishing',
      G,
      'Win chance: diminishing returns (1 = plain A / (A + B), lower flattens it)',
      CLASH_MODEL.probability,
      'diminishing',
      0.2,
      1,
      0.05,
    ),
    def(
      'clash.randomness',
      G,
      'Win chance: randomness (pulls the chance toward 50%)',
      CLASH_MODEL.probability,
      'randomness',
      0,
      0.9,
      0.05,
    ),
    def('clash.minP', G, 'Win chance: lowest chance for either side', CLASH_MODEL.probability, 'minP', 0, 0.5, 0.01),
    def('clash.maxP', G, 'Win chance: highest chance for either side', CLASH_MODEL.probability, 'maxP', 0.5, 1, 0.01),
    def(
      'clash.rhythmJitter',
      G,
      'Tapping rhythm unevenness in a clash (0.25 = up to 25%)',
      CLASH_MODEL,
      'rhythmJitter',
      0,
      0.9,
      0.05,
    ),
    def(
      'clash.formSwing',
      G,
      'AI tapping speed: how much it varies from clash to clash (0.15 = up to 15%)',
      CLASH_MODEL,
      'formSwing',
      0,
      0.5,
      0.05,
    ),
    ...(
      [
        ['tiredBelow', 'low health starts below this share of health', 1],
        ['health', 'most that low health takes away', 0.5],
        ['powerShare', 'share of a weakness or power buff that counts', 1],
        ['power', 'most that weakness or a power buff changes', 0.5],
        ['limit', 'most that everything together changes', 0.5],
      ] as const
    ).map(([key, label, max]) =>
      def(`clash.condition.${key}`, G, `Condition in a clash: ${label}`, CLASH_MODEL.condition, key, 0, max, 0.01),
    ),
    def('clash.finishMin', G, 'Base clash damage: narrowest win', CLASH.finishDamage, 'min', 0, 2000, 5),
    def('clash.finishMax', G, 'Base clash damage: biggest win', CLASH.finishDamage, 'max', 0, 2000, 5),
    def(
      'clash.tapMaxReduction',
      G,
      'Tapping: damage cut for a loser who tapped enough (0.3 = 30%)',
      CLASH_MODEL.tapping,
      'maxReduction',
      0,
      0.95,
      0.05,
    ),
    def(
      'clash.tapNoTapExtra',
      G,
      'Tapping: extra damage for a loser who did not tap (0.25 = 25%)',
      CLASH_MODEL.tapping,
      'noTapExtra',
      0,
      2,
      0.05,
    ),
    def(
      'clash.tapMinTaps',
      G,
      'Tapping: taps or fewer that count as not tapping',
      CLASH_MODEL.tapping,
      'minTaps',
      0,
      60,
      1,
    ),
    def(
      'clash.tapFullTaps',
      G,
      'Tapping: taps for the full damage cut (tapping difficulty)',
      CLASH_MODEL.tapping,
      'fullTaps',
      2,
      100,
      1,
    ),
  ];
  for (const [id, label] of CLASH_STYLES)
    out.push(def(`clash.style.${id}`, G, `Clash style bonus: ${label}`, CLASH_MODEL.style, id, -0.5, 1, 0.01));
  for (const ctx of CLASH_CONTEXTS)
    for (const [id, label] of CLASH_TRAITS)
      out.push(
        def(
          `clash.trait.${ctx}.${id}`,
          G,
          `Clash trait share in a ${ctx} clash: ${label}`,
          CLASH_MODEL.traitWeight[ctx],
          id,
          0,
          1,
          0.05,
        ),
      );
  return out;
};

const buttonSettings = (): SettingDef[] =>
  MENU_BUTTONS.flatMap((b) =>
    (['title', 'desc'] as const).flatMap((part) => {
      const name = `${b.title} ${part === 'title' ? 'title' : 'description'}`;
      return [
        def(
          `buttons.${b.id}.${part}X`,
          'Menu buttons',
          `${name}: left position (%, -1 = usual place)`,
          BUTTON_LAYOUT,
          `${b.id}.${part}X`,
          -1,
          100,
          0.5,
        ),
        def(
          `buttons.${b.id}.${part}Y`,
          'Menu buttons',
          `${name}: top position (%, -1 = usual place)`,
          BUTTON_LAYOUT,
          `${b.id}.${part}Y`,
          -1,
          100,
          0.5,
        ),
        def(
          `buttons.${b.id}.${part}Size`,
          'Menu buttons',
          `${name}: text size (1 = usual)`,
          BUTTON_LAYOUT,
          `${b.id}.${part}Size`,
          LAYOUT_LIMITS.sizeMin,
          LAYOUT_LIMITS.sizeMax,
          LAYOUT_LIMITS.sizeStep,
        ),
      ];
    }),
  );

/** One switch per playable fighter (owner, 21/12/2026): 1 keeps it in the pool, 0 removes it from pickers, random draws and tournaments. */
const POOL_FIGHTERS = allPlayableFighters(BUILT_IN_LIBRARY);
for (const c of POOL_FIGHTERS) FIGHTER_POOL[c.id] ??= 1;

export const SETTINGS: readonly SettingDef[] = [
  ...POOL_FIGHTERS.map((c) =>
    def(
      `fighters.${c.id}.inPool`,
      'Fighter pool',
      `${c.displayName}: in the pool (1) or removed (0)`,
      FIGHTER_POOL,
      c.id,
      0,
      1,
      1,
    ),
  ),
  {
    ...def(
      'display.desktopFullscreen',
      'Display',
      'Desktop: gameplay goes fullscreen',
      DISPLAY,
      'desktopFullscreen',
      0,
      1,
      1,
    ),
    options: [
      { label: 'Enabled', value: 1 },
      { label: 'Disabled (stays in the window, scaled to fit)', value: 0 },
    ],
  },
  ...Object.keys(MODE_ENABLED).map((id) =>
    def(`modes.${id}.enabled`, 'Game modes', `${MODE_LABELS[id] ?? id}: on (1) or off (0)`, MODE_ENABLED, id, 0, 1, 1),
  ),
  ...Object.keys(ARENA_SHOWN).map((id) =>
    def(`arenas.${id}.shown`, 'Arenas', `${ARENA_LABELS[id] ?? id}: shown (1) or hidden (0)`, ARENA_SHOWN, id, 0, 1, 1),
  ),
  {
    ...def(
      'tournament.bracket32Public',
      'Bracket size',
      '32-fighter tournament: who can play it',
      TOURNAMENT_RULES,
      'bracket32Public',
      0,
      1,
      1,
    ),
    options: [
      { label: 'Administrators only', value: 0 },
      { label: 'Everyone (uses the public format below)', value: 1 },
    ],
  },
  {
    ...def(
      'tournament.publicFormat',
      'Bracket size',
      'Public tournament format (once the 32-fighter draw is for everyone)',
      TOURNAMENT_RULES,
      'publicFormat',
      0,
      32,
      1,
    ),
    options: [
      { label: '16 fighters only', value: 16 },
      { label: '32 fighters only', value: 32 },
      { label: 'Both: players choose 16 or 32', value: 0 },
    ],
  },
  def(
    'tournament.regulationS',
    'Matches',
    'Match time before overtime (s)',
    TOURNAMENT_RULES,
    'regulationS',
    30,
    600,
    5,
  ),
  def(
    PUBLIC_RESET_ID,
    'Matches',
    'Public scoreboard reset number',
    TOURNAMENT_RULES,
    'publicScoreboardReset',
    0,
    100000,
    1,
  ),
  def('tournament.overtimeS', 'Matches', 'Overtime length (s)', TOURNAMENT_RULES, 'overtimeS', 5, 300, 5),
  def(
    'tournament.overtimeDamageRampPerS',
    'Matches',
    'Overtime: extra damage per second (0.04 = 4 %)',
    TOURNAMENT_RULES,
    'overtimeDamageRampPerS',
    0,
    0.5,
    0.01,
  ),
  def(
    'clash.triggerContacts',
    'Punch Clash',
    'Punch and block contacts that start a clash',
    CLASH,
    'triggerContacts',
    2,
    30,
    1,
  ),
  def(
    'motion.enabled',
    'Soft motion',
    'Ponytail and chest spring: on (1) or off (0)',
    SECONDARY_MOTION,
    'enabled',
    0,
    1,
    1,
  ),
  def(
    'motion.stiffness',
    'Soft motion',
    'Spring stiffness (higher snaps back sooner)',
    SECONDARY_MOTION,
    'stiffness',
    20,
    300,
    5,
  ),
  def(
    'motion.damping',
    'Soft motion',
    'Spring damping (higher settles sooner)',
    SECONDARY_MOTION,
    'damping',
    2,
    40,
    0.5,
  ),
  def(
    'motion.intensity',
    'Soft motion',
    'Spring intensity (0 = none, 1 = as designed)',
    SECONDARY_MOTION,
    'intensity',
    0,
    2,
    0.05,
  ),
  def('clash.cooldownS', 'Punch Clash', 'Pause between clashes (s)', CLASH, 'cooldownS', 0, 120, 1),
  def('clash.mashS', 'Punch Clash', 'Button-mashing time (s)', CLASH, 'mashS', 2, 10, 0.5),
  ...clashModelSettings(),
  def('boss.size', 'Boss Battle', 'Boss size (1 = a normal fighter)', BOSS_RULES, 'sizeMultiplier', 1, 3, 0.05),
  def('boss.health', 'Boss Battle', 'Boss health multiplier', BOSS_RULES, 'healthMultiplier', 0.5, 20, 0.25),
  def('boss.speed', 'Boss Battle', 'Boss movement speed multiplier', BOSS_RULES, 'speedMultiplier', 0.2, 1.5, 0.05),
  def(
    'boss.cooldown',
    'Boss Battle',
    'Boss ability cooldown multiplier',
    BOSS_RULES,
    'cooldownMultiplier',
    0.5,
    4,
    0.1,
  ),
  def('boss.damage', 'Boss Battle', 'Boss damage multiplier', BOSS_RULES, 'damageMultiplier', 0.25, 4, 0.05),
  // What makes a boss play like one (owner, 18/12/2026), for every boss, AI or player.
  def(
    'boss.knockbackTaken',
    'Boss Battle',
    'Share of a push a boss takes (0 = none)',
    BOSS_TRAITS,
    'knockbackTaken',
    0,
    1,
    0.05,
  ),
  def('boss.stunTaken', 'Boss Battle', 'Share of a stun a boss suffers', BOSS_TRAITS, 'stunTaken', 0, 1, 0.05),
  def('boss.pace', 'Boss Battle', 'Boss swing and cast speed (1 = normal)', BOSS_TRAITS, 'pace', 0.4, 1, 0.05),
  def(
    'boss.agility',
    'Boss Battle',
    'Boss turning, braking and dodging (1 = normal)',
    BOSS_TRAITS,
    'agility',
    0.2,
    1,
    0.05,
  ),
  def(
    'boss.whiffRecoveryS',
    'Boss Battle',
    'Seconds a boss is open after a missed heavy blow',
    BOSS_TRAITS,
    'whiffRecoveryS',
    0,
    2,
    0.05,
  ),
  def(
    'boss.extraFoeHealth',
    'Boss Battle',
    'Extra boss health per opponent beyond the first',
    BOSS_TRAITS,
    'extraFoeHealth',
    0,
    2,
    0.05,
  ),
  def('boss.knockbackDealt', 'Boss Battle', 'How much harder a boss pushes', BOSS_TRAITS, 'knockbackDealt', 1, 2, 0.05),
  def(
    'boss.impactScale',
    'Boss Battle',
    'Weight of a boss blow on screen (shake and freeze)',
    BOSS_TRAITS,
    'impactScale',
    1,
    3,
    0.05,
  ),
  ...bossOwnSettings(),
  def('throwing.reachM', 'Objects', 'Pick-up reach (m)', THROWING, 'reachM', 0.3, 3, 0.05),
  def('throwing.dropHoldS', 'Objects', 'Hold to put an object down (s)', THROWING, 'dropHoldS', 0.2, 3, 0.05),
  def('throwing.aimRangeM', 'Objects', 'Throw aim range (m)', THROWING, 'aimRangeM', 3, 30, 0.5),
  def('electric.stunS', 'Electric stun', 'Paralysis length (s)', ELECTRIC_STUN, 'stunS', 0.1, 5, 0.05),
  def(
    'electric.chainImmunityS',
    'Electric stun',
    'Immunity after a paralysis (s)',
    ELECTRIC_STUN,
    'chainImmunityS',
    0,
    15,
    0.1,
  ),
  ...throwableSettings(),
  ...finisherSettings(),
  ...buttonSettings(),
];

/** Admin "Throwables" section (owner, 08/12/2026): category ranges, factors and each prop's own base, min and max. */
function throwableSettings(): SettingDef[] {
  const out: SettingDef[] = [
    def(
      'throw.knockdown.massRatio',
      'Throwables: Big objects',
      'Knocks down at this share of the target weight (0.6 = 60 %)',
      THROW_KNOCKDOWN,
      'massRatio',
      0.05,
      3,
      0.05,
    ),
  ];
  const CAT_NAME: Record<ThrowCategory, string> = { small: 'Small', medium: 'Medium', big: 'Big' };
  for (const [id, c] of Object.entries(THROW_CATEGORIES) as [
    ThrowCategory,
    (typeof THROW_CATEGORIES)[ThrowCategory],
  ][]) {
    const g = `Throwables: ${CAT_NAME[id]} object ranges`;
    for (const f of ['min', 'base', 'max'] as const)
      out.push(def(`throw.cat.${id}.${f}`, g, `Damage ${f}`, c, f, 0, 1000, 1));
    out.push(def(`throw.cat.${id}.refMassKg`, g, 'Typical mass (kg)', c, 'refMassKg', 0.1, 5000, 0.1));
    out.push(def(`throw.cat.${id}.refVolumeM3`, g, 'Typical size (m³)', c, 'refVolumeM3', 0.001, 50, 0.01));
  }
  const FACTOR_NAME: Record<ThrowFactorId, string> = {
    weight: 'Weight',
    power: "Thrower's power",
    velocity: 'Velocity',
    size: 'Size',
    impactForce: 'Impact force',
  };
  for (const [id, f] of Object.entries(THROW_FACTORS) as [ThrowFactorId, (typeof THROW_FACTORS)[ThrowFactorId]][]) {
    const g = 'Throwables: damage factors';
    const n = FACTOR_NAME[id];
    out.push(def(`throw.factor.${id}.enabled`, g, `${n}: counts (1 = yes, 0 = no)`, f, 'enabled', 0, 1, 1));
    out.push(def(`throw.factor.${id}.influence`, g, `${n}: influence (0.2 = 20 %)`, f, 'influence', 0, 1, 0.01));
    out.push(def(`throw.factor.${id}.minMul`, g, `${n}: lowest multiplier`, f, 'minMul', 0.1, 1, 0.01));
    out.push(def(`throw.factor.${id}.maxMul`, g, `${n}: highest multiplier`, f, 'maxMul', 1, 3, 0.01));
  }
  for (const [kind, p] of Object.entries(THROW_PROPS)) {
    const k = PROP_KINDS[kind as keyof typeof PROP_KINDS];
    const g = `Throwables: ${CAT_NAME[p.category]} objects`;
    const name = `${k.label} (${k.massKg} kg)`;
    for (const f of ['base', 'min', 'max'] as const)
      out.push(def(`throw.item.${kind}.${f}`, g, `${name}: damage ${f}`, p, f, 0, 1000, 1));
  }
  return out;
}

export const SETTINGS_BY_ID: ReadonlyMap<string, SettingDef> = new Map(SETTINGS.map((s) => [s.id, s]));

/** The built-in values, taken when this module loads (before any setting has been applied). */
export const SETTING_DEFAULTS: Readonly<Record<string, number>> = Object.fromEntries(
  SETTINGS.map((s) => [s.id, s.target[s.key] as number]),
);

/**
 * Make the game use `values`; any setting not named goes back to its built-in value (so removing a changed setting really undoes it).
 * A value outside its limits, or not a number, is ignored. Returns how many settings differ from the built-in value afterwards.
 */
export function applySettings(values: Readonly<Record<string, number>>): number {
  let changed = 0;
  for (const s of SETTINGS) {
    const v = values[s.id];
    const use = typeof v === 'number' && Number.isFinite(v) && v >= s.min && v <= s.max ? v : SETTING_DEFAULTS[s.id]!;
    s.target[s.key] = use;
    if (use !== SETTING_DEFAULTS[s.id]) changed++;
  }
  return changed;
}

/** What the game is using now for a setting. */
export const currentSetting = (id: string): number | undefined => {
  const s = SETTINGS_BY_ID.get(id);
  return s ? (s.target[s.key] as number) : undefined;
};

/** The throw tuning the given settings would give (anything not named keeps its built-in value), for checking before it is applied. */
export function throwTuningWith(values: Readonly<Record<string, number>>): ThrowTuning {
  const t = {
    categories: structuredClone(THROW_CATEGORIES),
    factors: structuredClone(THROW_FACTORS),
    props: structuredClone(THROW_PROPS),
  };
  for (const s of SETTINGS) {
    if (!s.id.startsWith('throw.')) continue;
    const [, kind, name, field] = s.id.split('.') as [string, string, string, string];
    const v = values[s.id] ?? SETTING_DEFAULTS[s.id]!;
    const holder = (kind === 'cat' ? t.categories : kind === 'factor' ? t.factors : t.props) as unknown as Record<
      string,
      Record<string, number>
    >;
    const target = holder[name];
    if (target) target[field] = v;
  }
  return t;
}

/** Admin "Finishers" section (owner, 10/12/2026): each fighter's knock-out finisher can be switched off, shortened, softened, or given another fighter's look or sound. */
function finisherSettings(): SettingDef[] {
  const out: SettingDef[] = [];
  const looks = FINISHER_STYLES.length;
  const sounds = FINISHER_SOUNDS.length;
  for (const [id, f] of Object.entries(FINISHERS)) {
    const name = id.charAt(0).toUpperCase() + id.slice(1);
    const g = `Finisher: ${name}`;
    out.push(
      def(`finisher.${id}.enabled`, g, 'Plays when he wins: on (1) or off (0)', f, 'enabled', 0, 1, 1),
      def(`finisher.${id}.durationS`, g, 'Length (s)', f, 'durationS', FINISHER_MIN_S, FINISHER_MAX_S, 0.1),
      def(`finisher.${id}.intensity`, g, 'Effect strength (1 = as designed)', f, 'intensity', 0, 2, 0.1),
      def(`finisher.${id}.volume`, g, 'Sound volume (1 = as designed)', f, 'volume', 0, 2, 0.1),
      def(`finisher.${id}.style`, g, `Look (1-${looks}, see docs/design/FINISHERS.md)`, f, 'style', 1, looks, 1),
      def(`finisher.${id}.sound`, g, `Sound (1-${sounds}, same numbering)`, f, 'sound', 1, sounds, 1),
    );
  }
  return out;
}
